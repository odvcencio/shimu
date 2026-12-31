// Zero-new-dependency Tokio TCP + RFC 6455 WebSocket KDB1 fanout server.
// Reuses the existing locked tokio dependency inside rust_axum/Cargo.lock.
use std::env;
use std::io::Write;
use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::tcp::OwnedWriteHalf;
use tokio::net::TcpListener;
use tokio::sync::Mutex;

const WS_GUID: &str = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const KDB1_PAYLOAD_LEN: usize = 64;

fn resolve_port() -> u16 {
    let args: Vec<String> = env::args().collect();
    let mut i = 1;
    while i < args.len() {
        if args[i] == "--port" && i + 1 < args.len() {
            if let Ok(p) = args[i + 1].parse::<u16>() {
                return p;
            }
        } else if let Ok(p) = args[i].parse::<u16>() {
            return p;
        }
        i += 1;
    }
    if let Ok(s) = env::var("PORT") {
        if let Ok(p) = s.parse::<u16>() {
            return p;
        }
    }
    8080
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

fn build_kdb1_frame(rev: u32) -> [u8; 2 + KDB1_PAYLOAD_LEN] {
    let mut frame = [0u8; 2 + KDB1_PAYLOAD_LEN];
    frame[0] = 0x82; // FIN + binary opcode
    frame[1] = KDB1_PAYLOAD_LEN as u8;
    frame[2..6].copy_from_slice(&0x3142_444bu32.to_le_bytes()); // "KDB1"
    frame[6] = 1;
    frame[7] = 0x10;
    frame[8] = 1;
    frame[9] = 0;
    frame[10..14].copy_from_slice(&rev.to_le_bytes());
    frame[14..18].copy_from_slice(&0x0102_0304u32.to_le_bytes());
    frame[18..22].copy_from_slice(&36u32.to_le_bytes());
    frame[22] = 4;
    frame[23] = 0;
    frame[24] = 1;
    frame[25] = 0;
    frame[26..30].copy_from_slice(b"node");
    for i in 0..36 {
        frame[30 + i] = (65 + (i % 26)) as u8;
    }
    frame
}

fn find_header_end(buf: &[u8]) -> Option<usize> {
    buf.windows(4).position(|w| w == b"\r\n\r\n").map(|i| i + 4)
}

fn parse_req(raw: &[u8]) -> (String, Option<String>) {
    let text = String::from_utf8_lossy(raw);
    let mut lines = text.split("\r\n");
    let first = lines.next().unwrap_or("");
    let path = first.split_whitespace().nth(1).unwrap_or("/").to_string();
    let mut ws_key = None;
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().eq_ignore_ascii_case("sec-websocket-key") {
                ws_key = Some(v.trim().to_string());
            }
        }
    }
    (path, ws_key)
}

fn extract_rev(path: &str) -> u32 {
    if let Some(pos) = path.find("rev=") {
        let s = &path[pos + 4..];
        let digits: String = s.chars().take_while(|c| c.is_ascii_digit()).collect();
        return digits.parse::<u32>().unwrap_or(0);
    }
    0
}

#[tokio::main]
async fn main() {
    let port = resolve_port();
    let listener = TcpListener::bind(format!("127.0.0.1:{port}"))
        .await
        .expect("bind");
    let local_port = listener.local_addr().expect("local_addr").port();
    println!("READY {local_port}");
    let _ = std::io::stdout().flush();

    let clients: Arc<Mutex<Vec<OwnedWriteHalf>>> = Arc::new(Mutex::new(Vec::with_capacity(1024)));
    let mut buf = vec![0u8; 4096];

    loop {
        let (stream, _) = match listener.accept().await {
            Ok(pair) => pair,
            Err(_) => break,
        };
        let _ = stream.set_nodelay(true);
        let (mut rd, mut wr) = stream.into_split();

        let mut have = 0usize;
        let hdr_end = loop {
            match rd.read(&mut buf[have..]).await {
                Ok(0) | Err(_) => break None,
                Ok(n) => {
                    have += n;
                    if let Some(end) = find_header_end(&buf[..have]) {
                        break Some(end);
                    }
                    if have == buf.len() {
                        break None;
                    }
                }
            }
        };
        let Some(end) = hdr_end else { continue };
        let (path, ws_key) = parse_req(&buf[..end]);

        if path.starts_with("/ws") {
            let Some(key) = ws_key else { continue };
            let accept = ws_accept_key(&key);
            let reply = format!(
                "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n"
            );
            if wr.write_all(reply.as_bytes()).await.is_ok() {
                clients.lock().await.push(wr);
            }
        } else if path.starts_with("/count") {
            let n = clients.lock().await.len();
            let body = n.to_string();
            let resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(),
                body
            );
            let _ = wr.write_all(resp.as_bytes()).await;
        } else if path.starts_with("/trigger") {
            let mut cur_path = path;
            let mut pending = buf[end..have].to_vec();
            loop {
                if cur_path.starts_with("/trigger") {
                    let frame = build_kdb1_frame(extract_rev(&cur_path));
                    let mut list = clients.lock().await;
                    let mut sent = 0usize;
                    for c in list.iter_mut() {
                        if c.write_all(&frame).await.is_ok() {
                            sent += 1;
                        }
                    }
                    drop(list);
                    let body = sent.to_string();
                    let resp = format!(
                        "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: keep-alive\r\n\r\n{}",
                        body.len(),
                        body
                    );
                    if wr.write_all(resp.as_bytes()).await.is_err() {
                        break;
                    }
                } else if cur_path.starts_with("/count") {
                    let n = clients.lock().await.len();
                    let body = n.to_string();
                    let resp = format!(
                        "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: keep-alive\r\n\r\n{}",
                        body.len(),
                        body
                    );
                    if wr.write_all(resp.as_bytes()).await.is_err() {
                        break;
                    }
                } else if cur_path.starts_with("/quit") {
                    let _ = wr
                        .write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 4\r\nConnection: close\r\n\r\nbye\n")
                        .await;
                    return;
                } else {
                    break;
                }

                let next_end = loop {
                    if let Some(e) = find_header_end(&pending) {
                        break Some(e);
                    }
                    match rd.read(&mut buf).await {
                        Ok(0) | Err(_) => break None,
                        Ok(n) => pending.extend_from_slice(&buf[..n]),
                    }
                };
                let Some(ne) = next_end else { break };
                let (np, _) = parse_req(&pending[..ne]);
                pending.drain(..ne);
                cur_path = np;
            }
        } else if path.starts_with("/quit") {
            let _ = wr
                .write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 4\r\nConnection: close\r\n\r\nbye\n")
                .await;
            return;
        } else {
            let _ = wr
                .write_all(b"HTTP/1.1 404 Not Found\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 10\r\nConnection: close\r\n\r\nnot found\n")
                .await;
        }
    }
}
