package main

import (
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"fmt"
	"io"
	"math"
	"net"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	wsGUID         = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
	walMagic       = uint32(0x314c4157) // "WAL1"
	wsWriteTimeout = 2 * time.Second
)

func resolveArgs() (port string, walPath string) {
	port = "8080"
	walPath = "/tmp/go_reactive.wal"
	if p := os.Getenv("PORT"); p != "" {
		port = p
	}
	if w := os.Getenv("WAL_PATH"); w != "" {
		walPath = w
	}
	for i := 1; i < len(os.Args); i++ {
		switch {
		case os.Args[i] == "--port" && i+1 < len(os.Args):
			port = os.Args[i+1]
			i++
		case os.Args[i] == "--wal" && i+1 < len(os.Args):
			walPath = os.Args[i+1]
			i++
		case len(os.Args[i]) > 0 && os.Args[i][0] >= '0' && os.Args[i][0] <= '9':
			port = os.Args[i]
		}
	}
	return port, walPath
}

func wsAcceptKey(clientKey string) string {
	h := sha1.New()
	_, _ = h.Write([]byte(strings.TrimSpace(clientKey)))
	_, _ = h.Write([]byte(wsGUID))
	return base64.StdEncoding.EncodeToString(h.Sum(nil))
}

func encodeWsTextFrame(payload []byte) []byte {
	n := len(payload)
	if n < 126 {
		buf := make([]byte, 2+n)
		buf[0] = 0x81 // FIN + text opcode
		buf[1] = byte(n)
		copy(buf[2:], payload)
		return buf
	}
	buf := make([]byte, 4+n)
	buf[0] = 0x81
	buf[1] = 126
	binary.BigEndian.PutUint16(buf[2:4], uint16(n))
	copy(buf[4:], payload)
	return buf
}

func extractDelta(r *http.Request) (int64, bool) {
	raw := r.URL.RawQuery
	if raw == "" {
		return 1, true
	}
	found := false
	valStr := ""
	for _, part := range strings.Split(raw, "&") {
		if part == "" {
			continue
		}
		if part == "delta" {
			return 0, false
		}
		if strings.HasPrefix(part, "delta=") {
			if found {
				return 0, false
			}
			found = true
			valStr = part[len("delta="):]
		}
	}
	if !found {
		return 1, true
	}
	if valStr == "" || len(valStr) > 10 {
		return 0, false
	}
	for i := 0; i < len(valStr); i++ {
		if valStr[i] < '0' || valStr[i] > '9' {
			return 0, false
		}
	}
	v, err := strconv.ParseInt(valStr, 10, 64)
	if err != nil || v < 1 || v > math.MaxInt32 {
		return 0, false
	}
	return v, true
}

func writeAll(conn net.Conn, data []byte) bool {
	_ = conn.SetWriteDeadline(time.Now().Add(wsWriteTimeout))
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

func walAppendSync(f *os.File, rev uint64, total int64, delta int64) error {
	var rec [24]byte
	binary.LittleEndian.PutUint64(rec[0:8], rev)
	binary.LittleEndian.PutUint64(rec[8:16], uint64(total))
	binary.LittleEndian.PutUint32(rec[16:20], uint32(int32(delta)))
	binary.LittleEndian.PutUint32(rec[20:24], walMagic)
	if _, err := f.Write(rec[:]); err != nil {
		return err
	}
	return f.Sync()
}

func parityOf(v int64) string {
	if (v & 1) == 0 {
		return "even"
	}
	return "odd"
}

func main() {
	port, walPath := resolveArgs()
	walFile, err := os.OpenFile(walPath, os.O_CREATE|os.O_RDWR|os.O_TRUNC, 0o600)
	if err != nil {
		fmt.Fprintf(os.Stderr, "go_reactive wal: %v\n", err)
		os.Exit(1)
	}
	defer walFile.Close()

	ln, err := net.Listen("tcp", "127.0.0.1:"+port)
	if err != nil {
		fmt.Fprintf(os.Stderr, "go_reactive listen: %v\n", err)
		os.Exit(1)
	}
	defer ln.Close()

	var stateMu sync.Mutex
	var clients []net.Conn
	var total int64
	var rev uint64
	var walPoisoned bool

	closeClients := func() {
		stateMu.Lock()
		for _, c := range clients {
			_ = c.Close()
		}
		clients = nil
		stateMu.Unlock()
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Content-Length", "3")
		_, _ = w.Write([]byte("ok\n"))
	})

	mux.HandleFunc("/count", func(w http.ResponseWriter, r *http.Request) {
		stateMu.Lock()
		n := len(clients)
		stateMu.Unlock()
		body := strconv.Itoa(n)
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Content-Length", strconv.Itoa(len(body)))
		_, _ = w.Write([]byte(body))
	})

	mux.HandleFunc("/state", func(w http.ResponseWriter, r *http.Request) {
		stateMu.Lock()
		body := fmt.Sprintf(`{"rev":%d,"total":%d,"parity":"%s","sent":%d}`, rev, total, parityOf(total), len(clients))
		stateMu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Content-Length", strconv.Itoa(len(body)))
		_, _ = w.Write([]byte(body))
	})

	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		key := r.Header.Get("Sec-WebSocket-Key")
		if key == "" {
			http.Error(w, "missing Sec-WebSocket-Key", http.StatusBadRequest)
			return
		}
		hj, ok := w.(http.Hijacker)
		if !ok {
			http.Error(w, "hijack unsupported", http.StatusInternalServerError)
			return
		}
		conn, bufrw, err := hj.Hijack()
		if err != nil {
			return
		}
		if tcp, ok := conn.(*net.TCPConn); ok {
			_ = tcp.SetNoDelay(true)
		}
		reply := fmt.Sprintf("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n", wsAcceptKey(key))
		if _, err := bufrw.WriteString(reply); err != nil {
			_ = conn.Close()
			return
		}
		if err := bufrw.Flush(); err != nil {
			_ = conn.Close()
			return
		}
		stateMu.Lock()
		clients = append(clients, conn)
		stateMu.Unlock()
	})

	mux.HandleFunc("/api/mutate", func(w http.ResponseWriter, r *http.Request) {
		if r.Body != nil {
			_, _ = io.Copy(io.Discard, r.Body)
			_ = r.Body.Close()
		}
		delta, ok := extractDelta(r)
		if !ok {
			http.Error(w, "invalid delta (expected 1..2147483647)\n", http.StatusBadRequest)
			return
		}
		stateMu.Lock()
		if walPoisoned {
			stateMu.Unlock()
			http.Error(w, "wal poisoned after prior failure\n", http.StatusInternalServerError)
			return
		}
		if total > math.MaxInt64-delta {
			stateMu.Unlock()
			http.Error(w, "total overflow\n", http.StatusConflict)
			return
		}
		nextTotal := total + delta
		nextRev := rev + 1
		if err := walAppendSync(walFile, nextRev, nextTotal, delta); err != nil {
			walPoisoned = true
			stateMu.Unlock()
			http.Error(w, "wal fsync failed\n", http.StatusInternalServerError)
			return
		}
		total = nextTotal
		rev = nextRev
		parity := parityOf(total)
		diff := fmt.Sprintf(`{"rev":%d,"total":%d,"parity":"%s"}`, rev, total, parity)
		frame := encodeWsTextFrame([]byte(diff))
		sent := 0
		alive := clients[:0]
		for _, c := range clients {
			if writeAll(c, frame) {
				sent++
				alive = append(alive, c)
			} else {
				_ = c.Close()
			}
		}
		clients = alive
		stateMu.Unlock()

		body := fmt.Sprintf(`{"rev":%d,"total":%d,"parity":"%s","sent":%d}`, nextRev, nextTotal, parity, sent)
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Content-Length", strconv.Itoa(len(body)))
		_, _ = w.Write([]byte(body))
	})

	srv := &http.Server{Handler: mux}
	mux.HandleFunc("/quit", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Content-Length", "4")
		_, _ = w.Write([]byte("bye\n"))
		go func() {
			closeClients()
			_ = srv.Close()
		}()
	})

	fmt.Printf("READY %d\n", ln.Addr().(*net.TCPAddr).Port)
	_ = srv.Serve(ln)
	closeClients()
}
