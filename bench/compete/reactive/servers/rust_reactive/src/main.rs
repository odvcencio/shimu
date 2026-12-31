// Zero-new-dependency Tokio TCP + RFC 6455 WebSocket + fsync WAL reactive server.
use std::env;
use std::fs::{File, OpenOptions};
use std::io::Write;
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::tcp::OwnedWriteHalf;
use tokio::net::TcpListener;
use tokio::sync::Mutex;

const WS_GUID: &str = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const WAL_MAGIC: u32 = 0x314c_4157; // "WAL1"
const WS_WRITE_TIMEOUT: Duration = Duration::from_secs(2);

fn resolve_args() -> (u16, String) {
    let mut port: u16 = env::var("PORT")
        .ok()
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(8080);
    let mut wal_path = env::var("WAL_PATH").unwrap_or_else(|_| "/tmp/rust_reactive.wal".to_string());
    let args: Vec<String> = env::args().collect();
    let mut i = 1;
    while i < args.len() {
        if args[i] == "--port" && i + 1 < args.len() {
            if let Ok(p) = args[i + 1].parse::<u16>() {
                port = p;
            }
            i += 2;
            continue;
        }
        if args[i] == "--wal" && i + 1 < args.len() {
            wal_path = args[i + 1].clone();
            i += 2;
            continue;
        }
        if let Ok(p) = args[i].parse::<u16>() {
            port = p;
        }
        i += 1;
    }
    (port, wal_path)
}

fn sha1(data: &[u8]) -> [u8; 20] {
    let mut h: [u32; 5] = [
        0x6745_2301,
        0xefcd_ab89,
        0x98ba_dcfe,
        0x1032_5476,
        0xc3d2_e1f0,
    ];
    let mut msg = Vec::with_capacity(((data.len() + 9 + 63) / 64) * 64);
    msg.extend_from_slice(data);
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    let bit_len = (data.len() as u64) * 8;
    msg.extend_from_slice(&bit_len.to_be_bytes());
    let mut w = [0u32; 80];
    for chunk in msg.chunks_exact(64) {
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }
        for i in 16..80 {
            w[i] = (w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]).rotate_left(1);
        }
        let (mut a, mut b, mut c, mut d, mut e) = (h[0], h[1], h[2], h[3], h[4]);
        for i in 0..80 {
            let (f, k) = match i {
                0..=19 => ((b & c) | ((!b) & d), 0x5a82_7999u32),
                20..=39 => (b ^ c ^ d, 0x6ed9_eba1u32),
                40..=59 => ((b & c) | (b & d) | (c & d), 0x8f1b_bcdcu32),
                _ => (b ^ c ^ d, 0xca62_c1d6u32),
            };
            let temp = a
                .rotate_left(5)
                .wrapping_add(f)
                .wrapping_add(e)
                .wrapping_add(k)
                .wrapping_add(w[i]);
            e = d;
            d = c;
            c = b.rotate_left(30);
            b = a;
            a = temp;
        }
        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
    }
    let mut out = [0u8; 20];
    for i in 0..5 {
        out[i * 4..i * 4 + 4].copy_from_slice(&h[i].to_be_bytes());
    }
    out
}

fn base64_encode(src: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((src.len() + 2) / 3) * 4);
    for chunk in src.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let v = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((v >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((v >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((v >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(v & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn ws_accept_key(key: &str) -> String {
    let mut input = String::with_capacity(key.len() + WS_GUID.len());
    input.push_str(key.trim());
    input.push_str(WS_GUID);
    base64_encode(&sha1(input.as_bytes()))
}

fn encode_ws_text_frame(payload: &[u8]) -> Vec<u8> {
    let n = payload.len();
    if n < 126 {
        let mut buf = Vec::with_capacity(2 + n);
        buf.push(0x81); // FIN + text opcode
        buf.push(n as u8);
        buf.extend_from_slice(payload);
        buf
    } else {
        let mut buf = Vec::with_capacity(4 + n);
        buf.push(0x81);
        buf.push(126);
        buf.extend_from_slice(&(n as u16).to_be_bytes());
        buf.extend_from_slice(payload);
        buf
    }
}

fn find_header_end(buf: &[u8]) -> Option<usize> {
    buf.windows(4).position(|w| w == b"\r\n\r\n").map(|i| i + 4)
}

fn parse_req(raw: &[u8]) -> (String, Option<String>, usize) {
    let text = String::from_utf8_lossy(raw);
    let mut lines = text.split("\r\n");
    let first = lines.next().unwrap_or("");
    let path = first.split_whitespace().nth(1).unwrap_or("/").to_string();
    let mut ws_key = None;
    let mut content_len = 0usize;
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            let kl = k.trim();
            if kl.eq_ignore_ascii_case("sec-websocket-key") {
                ws_key = Some(v.trim().to_string());
            } else if kl.eq_ignore_ascii_case("content-length") {
                content_len = v.trim().parse::<usize>().unwrap_or(0);
            }
        }
    }
    (path, ws_key, content_len)
}

fn extract_delta(path: &str) -> Result<i64, ()> {
    let Some(qpos) = path.find('?') else {
        return Ok(1);
    };
    let mut found = None;
    for pair in path[qpos + 1..].split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == "delta" {
                found = Some(v);
                break;
            }
        } else if pair == "delta" {
            return Err(());
        }
    }
    let Some(raw) = found else {
        return Ok(1);
    };
    if raw.is_empty() || raw.len() > 10 || !raw.bytes().all(|b| b.is_ascii_digit()) {
        return Err(());
    }
    let val = raw.parse::<i64>().map_err(|_| ())?;
    if val < 1 || val > i32::MAX as i64 {
        return Err(());
    }
    Ok(val)
}

fn wal_append_sync(file: &mut File, rev: u64, total: i64, delta: i64) -> std::io::Result<()> {
    let mut rec = [0u8; 24];
    rec[0..8].copy_from_slice(&rev.to_le_bytes());
    rec[8..16].copy_from_slice(&(total as u64).to_le_bytes());
    rec[16..20].copy_from_slice(&(delta as i32).to_le_bytes());
    rec[20..24].copy_from_slice(&WAL_MAGIC.to_le_bytes());
    file.write_all(&rec)?;
    file.sync_all()
}

fn parity_of(v: i64) -> &'static str {
    if (v & 1) == 0 {
        "even"
    } else {
        "odd"
    }
}

fn format_plain(code: u16, reason: &str, body: &str, keep: bool) -> String {
    let conn = if keep { "keep-alive" } else { "close" };
    format!(
        "HTTP/1.1 {} {}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: {}\r\n\r\n{}",
        code,
        reason,
        body.len(),
        conn,
        body
    )
}

fn format_json(body: &str, keep: bool) -> String {
    let conn = if keep { "keep-alive" } else { "close" };
    format!(
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: {}\r\n\r\n{}",
        body.len(),
        conn,
        body
    )
}

#[tokio::main(flavor = "multi_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let (port, wal_path) = resolve_args();
    let mut wal_file = OpenOptions::new()
        .create(true)
        .read(true)
        .write(true)
        .truncate(true)
        .open(&wal_path)?;

    let listener = TcpListener::bind(("127.0.0.1", port)).await?;
    let assigned = listener.local_addr()?.port();
    println!("READY {}", assigned);
    std::io::stdout().flush()?;

    let clients: Arc<Mutex<Vec<OwnedWriteHalf>>> = Arc::new(Mutex::new(Vec::with_capacity(1024)));
    let mut total: i64 = 0;
    let mut rev: u64 = 0;
    let mut wal_poisoned = false;

    loop {
        let (stream, _) = match listener.accept().await {
            Ok(pair) => pair,
            Err(_) => break,
        };
        let _ = stream.set_nodelay(true);
        let (mut reader, mut writer) = stream.into_split();
        let mut buf = Vec::with_capacity(1024);
        let mut tmp = [0u8; 1024];
        let hdr_end = loop {
            match reader.read(&mut tmp).await {
                Ok(0) | Err(_) => break None,
                Ok(n) => {
                    buf.extend_from_slice(&tmp[..n]);
                    if let Some(end) = find_header_end(&buf) {
                        break Some(end);
                    }
                    if buf.len() > 8192 {
                        break None;
                    }
                }
            }
        };
        let Some(end) = hdr_end else {
            continue;
        };
        let (path, ws_key, content_len) = parse_req(&buf[..end]);
        buf.drain(..end);
        while buf.len() < content_len {
            match reader.read(&mut tmp).await {
                Ok(0) | Err(_) => break,
                Ok(n) => buf.extend_from_slice(&tmp[..n]),
            }
        }
        if content_len > 0 && buf.len() >= content_len {
            buf.drain(..content_len);
        }

        if path.starts_with("/ws") {
            let Some(key) = ws_key else {
                continue;
            };
            let accept = ws_accept_key(&key);
            let reply = format!(
                "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {}\r\n\r\n",
                accept
            );
            if writer.write_all(reply.as_bytes()).await.is_ok() {
                clients.lock().await.push(writer);
            }
        } else if path.starts_with("/health") {
            let resp = format_plain(200, "OK", "ok\n", false);
            let _ = writer.write_all(resp.as_bytes()).await;
        } else if path.starts_with("/count") {
            let n = clients.lock().await.len();
            let resp = format_plain(200, "OK", &n.to_string(), false);
            let _ = writer.write_all(resp.as_bytes()).await;
        } else if path.starts_with("/state") {
            let n = clients.lock().await.len();
            let body = format!(
                r#"{{"rev":{},"total":{},"parity":"{}","sent":{}}}"#,
                rev,
                total,
                parity_of(total),
                n
            );
            let resp = format_json(&body, false);
            let _ = writer.write_all(resp.as_bytes()).await;
        } else if path.starts_with("/api/mutate") {
            let mut cur_path = path;
            loop {
                if cur_path.starts_with("/api/mutate") {
                    if wal_poisoned {
                        let resp = format_plain(500, "Internal Server Error", "wal poisoned after prior failure\n", false);
                        let _ = writer.write_all(resp.as_bytes()).await;
                        break;
                    }
                    let delta_res = extract_delta(&cur_path);
                    if delta_res.is_err() {
                        let resp = format_plain(400, "Bad Request", "invalid delta (expected 1..2147483647)\n", true);
                        if writer.write_all(resp.as_bytes()).await.is_err() {
                            break;
                        }
                    } else {
                        let delta = delta_res.unwrap();
                        let Some(next_total) = total.checked_add(delta) else {
                            let resp = format_plain(409, "Conflict", "total overflow\n", true);
                            if writer.write_all(resp.as_bytes()).await.is_err() {
                                break;
                            }
                            let next_end = loop {
                                if let Some(e) = find_header_end(&buf) {
                                    break Some(e);
                                }
                                match reader.read(&mut tmp).await {
                                    Ok(0) | Err(_) => break None,
                                    Ok(n) => buf.extend_from_slice(&tmp[..n]),
                                }
                            };
                            let Some(e) = next_end else {
                                break;
                            };
                            let (np, _, cl) = parse_req(&buf[..e]);
                            buf.drain(..e);
                            while buf.len() < cl {
                                match reader.read(&mut tmp).await {
                                    Ok(0) | Err(_) => break,
                                    Ok(n) => buf.extend_from_slice(&tmp[..n]),
                                }
                            }
                            if cl > 0 && buf.len() >= cl {
                                buf.drain(..cl);
                            }
                            cur_path = np;
                            continue;
                        };
                        let next_rev = rev + 1;
                        if wal_append_sync(&mut wal_file, next_rev, next_total, delta).is_err() {
                            wal_poisoned = true;
                            let resp = format_plain(500, "Internal Server Error", "wal fsync failed\n", false);
                            let _ = writer.write_all(resp.as_bytes()).await;
                            break;
                        }
                        total = next_total;
                        rev = next_rev;
                        let parity = parity_of(total);
                        let diff = format!(
                            r#"{{"rev":{},"total":{},"parity":"{}"}}"#,
                            rev, total, parity
                        );
                        let frame = encode_ws_text_frame(diff.as_bytes());
                        let mut list = clients.lock().await;
                        let mut sent = 0usize;
                        let mut alive = Vec::with_capacity(list.len());
                        for mut w in list.drain(..) {
                            match tokio::time::timeout(WS_WRITE_TIMEOUT, w.write_all(&frame)).await {
                                Ok(Ok(())) => {
                                    sent += 1;
                                    alive.push(w);
                                }
                                _ => {
                                    let _ = w.shutdown().await;
                                }
                            }
                        }
                        *list = alive;
                        drop(list);
                        let body = format!(
                            r#"{{"rev":{},"total":{},"parity":"{}","sent":{}}}"#,
                            rev, total, parity, sent
                        );
                        let resp = format_json(&body, true);
                        if writer.write_all(resp.as_bytes()).await.is_err() {
                            break;
                        }
                    }
                } else if cur_path.starts_with("/count") {
                    let n = clients.lock().await.len();
                    let resp = format_plain(200, "OK", &n.to_string(), true);
                    if writer.write_all(resp.as_bytes()).await.is_err() {
                        break;
                    }
                } else if cur_path.starts_with("/state") {
                    let n = clients.lock().await.len();
                    let body = format!(
                        r#"{{"rev":{},"total":{},"parity":"{}","sent":{}}}"#,
                        rev,
                        total,
                        parity_of(total),
                        n
                    );
                    let resp = format_json(&body, true);
                    if writer.write_all(resp.as_bytes()).await.is_err() {
                        break;
                    }
                } else if cur_path.starts_with("/quit") {
                    let resp = format_plain(200, "OK", "bye\n", false);
                    let _ = writer.write_all(resp.as_bytes()).await;
                    let _ = writer.shutdown().await;
                    clients.lock().await.clear();
                    return Ok(());
                } else {
                    let resp = format_plain(404, "Not Found", "not found\n", false);
                    let _ = writer.write_all(resp.as_bytes()).await;
                    break;
                }

                let next_end = loop {
                    if let Some(e) = find_header_end(&buf) {
                        break Some(e);
                    }
                    match reader.read(&mut tmp).await {
                        Ok(0) | Err(_) => break None,
                        Ok(n) => buf.extend_from_slice(&tmp[..n]),
                    }
                };
                let Some(e) = next_end else {
                    break;
                };
                let (np, _, cl) = parse_req(&buf[..e]);
                buf.drain(..e);
                while buf.len() < cl {
                    match reader.read(&mut tmp).await {
                        Ok(0) | Err(_) => break,
                        Ok(n) => buf.extend_from_slice(&tmp[..n]),
                    }
                }
                if cl > 0 && buf.len() >= cl {
                    buf.drain(..cl);
                }
                cur_path = np;
            }
        } else if path.starts_with("/quit") {
            let resp = format_plain(200, "OK", "bye\n", false);
            let _ = writer.write_all(resp.as_bytes()).await;
            clients.lock().await.clear();
            return Ok(());
        } else {
            let resp = format_plain(404, "Not Found", "not found\n", false);
            let _ = writer.write_all(resp.as_bytes()).await;
        }
    }
    Ok(())
}
