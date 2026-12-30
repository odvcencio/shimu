use axum::{
    http::{header, HeaderValue, StatusCode},
    response::IntoResponse,
    routing::get,
    Router,
};
use std::env;
use std::io::Write;
use tokio::net::TcpListener;

const INDEX_HTML: &[u8] = b"<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Shimu Cross-Framework Loopback Benchmark</title>\n</head>\n<body>\n<header><h1>Cross-Framework Benchmark</h1></header>\n<main>\n<p>Identical HTTP/1.1 loopback payload served byte-for-byte across native runtimes.</p>\n<ul>\n<li>Item 1: alpha (active)</li>\n<li>Item 2: beta (active)</li>\n<li>Item 3: gamma (idle)</li>\n</ul>\n</main>\n<footer><span>v1.0</span></footer>\n</body>\n</html>\n";
const API_JSON: &[u8] = br#"{"service":"shimu-cross-bench","status":"ok","items":[{"id":1,"name":"alpha","active":true},{"id":2,"name":"beta","active":true},{"id":3,"name":"gamma","active":false}],"version":"1.0"}"#;
const HEALTH_TXT: &[u8] = b"ok\n";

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

async fn index() -> impl IntoResponse {
    (
        StatusCode::OK,
        [(
            header::CONTENT_TYPE,
            HeaderValue::from_static("text/html; charset=utf-8"),
        )],
        INDEX_HTML,
    )
}

async fn api_json() -> impl IntoResponse {
    (
        StatusCode::OK,
        [(
            header::CONTENT_TYPE,
            HeaderValue::from_static("application/json"),
        )],
        API_JSON,
    )
}

async fn health() -> impl IntoResponse {
    (
        StatusCode::OK,
        [(
            header::CONTENT_TYPE,
            HeaderValue::from_static("text/plain; charset=utf-8"),
        )],
        HEALTH_TXT,
    )
}

#[tokio::main]
async fn main() {
    let port = resolve_port();
    let app = Router::new()
        .route("/", get(index))
        .route("/api/json", get(api_json))
        .route("/health", get(health));

    let addr = format!("127.0.0.1:{port}");
    let listener = TcpListener::bind(&addr).await.expect("bind");
    let local_port = listener.local_addr().expect("local_addr").port();
    println!("READY {local_port}");
    let _ = std::io::stdout().flush();
    axum::serve(listener, app).await.expect("serve");
}
