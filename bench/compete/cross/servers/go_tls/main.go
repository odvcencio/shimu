package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"fmt"
	"math/big"
	"net"
	"net/http"
	"os"
	"strconv"
	"time"
)

var (
	indexHTML = []byte("<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Shimu Cross-Framework Loopback Benchmark</title>\n</head>\n<body>\n<header><h1>Cross-Framework Benchmark</h1></header>\n<main>\n<p>Identical HTTP/1.1 loopback payload served byte-for-byte across native runtimes.</p>\n<ul>\n<li>Item 1: alpha (active)</li>\n<li>Item 2: beta (active)</li>\n<li>Item 3: gamma (idle)</li>\n</ul>\n</main>\n<footer><span>v1.0</span></footer>\n</body>\n</html>\n")
	apiJSON   = []byte(`{"service":"shimu-cross-bench","status":"ok","items":[{"id":1,"name":"alpha","active":true},{"id":2,"name":"beta","active":true},{"id":3,"name":"gamma","active":false}],"version":"1.0"}`)
	healthTxt = []byte("ok\n")

	indexLen  = strconv.Itoa(len(indexHTML))
	apiLen    = strconv.Itoa(len(apiJSON))
	healthLen = strconv.Itoa(len(healthTxt))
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
	return "8443"
}

func makeEphemeralP256Cert() (tls.Certificate, error) {
	priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return tls.Certificate{}, err
	}
	serial, err := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 127))
	if err != nil {
		return tls.Certificate{}, err
	}
	now := time.Now()
	tmpl := x509.Certificate{
		SerialNumber:          serial,
		Subject:               pkix.Name{CommonName: "localhost"},
		NotBefore:             now.Add(-1 * time.Hour),
		NotAfter:              now.Add(7 * 24 * time.Hour),
		KeyUsage:              x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign,
		ExtKeyUsage:           []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		BasicConstraintsValid: true,
		IsCA:                  true,
		DNSNames:              []string{"localhost"},
		IPAddresses:           []net.IP{net.ParseIP("127.0.0.1")},
	}
	der, err := x509.CreateCertificate(rand.Reader, &tmpl, &tmpl, &priv.PublicKey, priv)
	if err != nil {
		return tls.Certificate{}, err
	}
	return tls.Certificate{
		Certificate: [][]byte{der},
		PrivateKey:  priv,
	}, nil
}

func writeSecHeaders(h http.Header) {
	h.Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
}

func main() {
	port := resolvePort()
	cert, err := makeEphemeralP256Cert()
	if err != nil {
		fmt.Fprintf(os.Stderr, "go_tls: cert: %v\n", err)
		os.Exit(1)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		h := w.Header()
		h.Set("Content-Type", "text/html; charset=utf-8")
		h.Set("Content-Length", indexLen)
		writeSecHeaders(h)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(indexHTML)
	})
	mux.HandleFunc("GET /api/json", func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Type", "application/json")
		h.Set("Content-Length", apiLen)
		writeSecHeaders(h)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(apiJSON)
	})
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Type", "text/plain; charset=utf-8")
		h.Set("Content-Length", healthLen)
		writeSecHeaders(h)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(healthTxt)
	})

	tlsCfg := &tls.Config{
		MinVersion:   tls.VersionTLS13,
		MaxVersion:   tls.VersionTLS13,
		Certificates: []tls.Certificate{cert},
		NextProtos:   []string{"h2", "http/1.1"},
	}

	rawLn, err := net.Listen("tcp", "127.0.0.1:"+port)
	if err != nil {
		fmt.Fprintf(os.Stderr, "go_tls: %v\n", err)
		os.Exit(1)
	}
	fmt.Printf("READY %d\n", rawLn.Addr().(*net.TCPAddr).Port)
	srv := &http.Server{
		Handler:   mux,
		TLSConfig: tlsCfg,
	}
	if err := srv.ServeTLS(rawLn, "", ""); err != nil {
		fmt.Fprintf(os.Stderr, "go_tls: %v\n", err)
		os.Exit(1)
	}
}
