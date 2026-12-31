package main

import (
	"bufio"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"fmt"
	"net"
	"os"
	"strconv"
	"strings"
	"sync"
)

const (
	wsGUID         = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
	kdb1PayloadLen = 64
)

func resolvePort() string {
	for i := 1; i < len(os.Args); i++ {
		if os.Args[i] == "--port" && i+1 < len(os.Args) {
			return os.Args[i+1]
		}
		if len(os.Args[i]) > 0 && os.Args[i][0] >= '0' && os.Args[i][0] <= '9' {
			return os.Args[i]
		}
	}
	if p := os.Getenv("PORT"); p != "" {
		return p
	}
	return "8080"
}

func wsAcceptKey(clientKey string) string {
	h := sha1.New()
	_, _ = h.Write([]byte(strings.TrimSpace(clientKey)))
	_, _ = h.Write([]byte(wsGUID))
	return base64.StdEncoding.EncodeToString(h.Sum(nil))
}

func buildKdb1Payload(rev uint32) [kdb1PayloadLen]byte {
	var out [kdb1PayloadLen]byte
	binary.LittleEndian.PutUint32(out[0:4], 0x3142444b) // "KDB1"
	out[4] = 1
	out[5] = 0x10
	out[6] = 1
	out[7] = 0
	binary.LittleEndian.PutUint32(out[8:12], rev)
	binary.LittleEndian.PutUint32(out[12:16], 0x01020304)
	binary.LittleEndian.PutUint32(out[16:20], 36)
	out[20] = 4
	out[21] = 0
	out[22] = 1
	out[23] = 0
	copy(out[24:28], "node")
	for i := 0; i < 36; i++ {
		out[28+i] = byte(65 + (i % 26))
	}
	return out
}

func encodeWsBinaryFrame(payload []byte) []byte {
	n := len(payload)
	if n < 126 {
		buf := make([]byte, 2+n)
		buf[0] = 0x82
		buf[1] = byte(n)
		copy(buf[2:], payload)
		return buf
	}
	buf := make([]byte, 4+n)
	buf[0] = 0x82
	buf[1] = 126
	binary.BigEndian.PutUint16(buf[2:4], uint16(n))
	copy(buf[4:], payload)
	return buf
}

func readHeaders(br *bufio.Reader) (string, map[string]string, error) {
	reqLine, err := br.ReadString('\n')
	if err != nil {
		return "", nil, err
	}
	reqLine = strings.TrimRight(reqLine, "\r\n")
	parts := strings.SplitN(reqLine, " ", 3)
	if len(parts) < 2 {
		return "", nil, fmt.Errorf("bad request line: %q", reqLine)
	}
	headers := make(map[string]string, 8)
	for {
		line, err := br.ReadString('\n')
		if err != nil {
			return "", nil, err
		}
		line = strings.TrimRight(line, "\r\n")
		if line == "" {
			break
		}
		if colon := strings.IndexByte(line, ':'); colon > 0 {
			headers[strings.ToLower(strings.TrimSpace(line[:colon]))] = strings.TrimSpace(line[colon+1:])
		}
	}
	return parts[1], headers, nil
}

func extractRev(path string) uint32 {
	idx := strings.Index(path, "rev=")
	if idx < 0 {
		return 0
	}
	s := path[idx+4:]
	end := 0
	for end < len(s) && s[end] >= '0' && s[end] <= '9' {
		end++
	}
	v, _ := strconv.ParseUint(s[:end], 10, 32)
	return uint32(v)
}

func writePlain(conn net.Conn, val int, keep bool) error {
	body := strconv.Itoa(val)
	connHdr := "close"
	if keep {
		connHdr = "keep-alive"
	}
	resp := fmt.Sprintf("HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: %d\r\nConnection: %s\r\n\r\n%s",
		len(body), connHdr, body)
	_, err := conn.Write([]byte(resp))
	return err
}

func writeAll(conn net.Conn, data []byte) bool {
	sent := 0
	for sent < len(data) {
		n, err := conn.Write(data[sent:])
		if err != nil || n == 0 {
			return false
		}
		sent += n
	}
	return true
}

func main() {
	port := resolvePort()
	ln, err := net.Listen("tcp", "127.0.0.1:"+port)
	if err != nil {
		fmt.Fprintf(os.Stderr, "go_ws: %v\n", err)
		os.Exit(1)
	}
	fmt.Printf("READY %d\n", ln.Addr().(*net.TCPAddr).Port)

	var mu sync.Mutex
	clients := make([]net.Conn, 0, 1024)

	broadcast := func(rev uint32) int {
		payload := buildKdb1Payload(rev)
		frame := encodeWsBinaryFrame(payload[:])
		mu.Lock()
		sent := 0
		for _, c := range clients {
			if writeAll(c, frame) {
				sent++
			}
		}
		mu.Unlock()
		return sent
	}

	for {
		conn, err := ln.Accept()
		if err != nil {
			break
		}
		if tcp, ok := conn.(*net.TCPConn); ok {
			_ = tcp.SetNoDelay(true)
		}
		br := bufio.NewReaderSize(conn, 1024)
		path, hdrs, err := readHeaders(br)
		if err != nil {
			_ = conn.Close()
			continue
		}
		if strings.HasPrefix(path, "/ws") {
			key := hdrs["sec-websocket-key"]
			if key == "" {
				_ = conn.Close()
				continue
			}
			reply := fmt.Sprintf("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n", wsAcceptKey(key))
			if !writeAll(conn, []byte(reply)) {
				_ = conn.Close()
				continue
			}
			mu.Lock()
			clients = append(clients, conn)
			mu.Unlock()
		} else if strings.HasPrefix(path, "/count") {
			mu.Lock()
			n := len(clients)
			mu.Unlock()
			_ = writePlain(conn, n, false)
			_ = conn.Close()
		} else if strings.HasPrefix(path, "/trigger") {
			first := true
			curPath := path
			for {
				if !first {
					p, _, err := readHeaders(br)
					if err != nil {
						break
					}
					curPath = p
				}
				first = false
				if strings.HasPrefix(curPath, "/trigger") {
					sent := broadcast(extractRev(curPath))
					if err := writePlain(conn, sent, true); err != nil {
						break
					}
				} else if strings.HasPrefix(curPath, "/count") {
					mu.Lock()
					n := len(clients)
					mu.Unlock()
					if err := writePlain(conn, n, true); err != nil {
						break
					}
				} else if strings.HasPrefix(curPath, "/quit") {
					_, _ = conn.Write([]byte("HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 4\r\nConnection: close\r\n\r\nbye\n"))
					_ = conn.Close()
					_ = ln.Close()
					mu.Lock()
					for _, c := range clients {
						_ = c.Close()
					}
					mu.Unlock()
					return
				} else {
					break
				}
			}
			_ = conn.Close()
		} else if strings.HasPrefix(path, "/quit") {
			_, _ = conn.Write([]byte("HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 4\r\nConnection: close\r\n\r\nbye\n"))
			_ = conn.Close()
			_ = ln.Close()
			mu.Lock()
			for _, c := range clients {
				_ = c.Close()
			}
			mu.Unlock()
			return
		} else {
			_, _ = conn.Write([]byte("HTTP/1.1 404 Not Found\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 10\r\nConnection: close\r\n\r\nnot found\n"))
			_ = conn.Close()
		}
	}
}
