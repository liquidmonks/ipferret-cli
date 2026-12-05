# IPFerret CLI (`ipferret`)

[![CI](https://github.com/liquidmonks/ipferret-cli/actions/workflows/ci.yml/badge.svg)](https://github.com/liquidmonks/ipferret-cli/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/liquidmonks/ipferret-cli?color=0ea5e9&label=release)](https://github.com/liquidmonks/ipferret-cli/releases/latest)
[![Dependencies](https://img.shields.io/badge/dependencies-0-10b981)](./package.json)
[![Node](https://img.shields.io/badge/node-%3E%3D18-339933?logo=nodedotjs&logoColor=white)](./package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

Fast, **zero-dependency** terminal CLI for inspecting public IPs, ASN & geolocation, DNS-over-HTTPS records, cross-RIR RDAP WHOIS, outbound HTTP headers, CIDR subnet splits, and WireGuard / PPPoE path MTU — powered by **[IPFerret.com](https://ipferret.com)**.

- **Zero runtime dependencies** (pure Node.js 18+ ESM + native `fetch` & `BigInt`)
- **Privacy-first**: No accounts, no API keys, no fingerprinting, and raw IPs are never stored in a database ([Privacy Policy](https://ipferret.com/privacy))
- **Offline math built in**: `cidr` subnet splitting (including AWS VPC `-5` host math & IPv6) and `mtu` tunnel overhead calculation run 100% locally with zero network calls

---

## Quick Start

Install the standalone **23 KB single-file executable** from [GitHub Releases](https://github.com/liquidmonks/ipferret-cli/releases/latest) (requires Node.js 18+, zero dependencies):

```bash
curl -fsSL https://github.com/liquidmonks/ipferret-cli/releases/latest/download/ipferret \
  -o ~/.local/bin/ipferret && chmod +x ~/.local/bin/ipferret
```

*(Or clone and run directly from source: `git clone https://github.com/liquidmonks/ipferret-cli.git && node ipferret-cli/bin/ipferret.mjs`.)*

```bash
# Sniff out your public IPv4/IPv6, ASN, ISP, and approximate location
ipferret

# Bare IP only (handy for shell scripts, firewall rules, and CI logs)
ipferret ip --plain

# Batch IP + ASN + Cloud provider lookup (1 to 100 IPs)
ipferret lookup 1.1.1.1 8.8.8.8 2606:4700:4700::1111

# DNS-over-HTTPS lookup (A, AAAA, MX, TXT, NS, CNAME, SOA, CAA, PTR, SRV)
ipferret dns cloudflare.com MX

# Live cross-RIR RDAP registration & abuse contact lookup
ipferret whois 1.1.1.1

# Offline CIDR calculator & VPC subnet splitter (IPv4 + IPv6)
ipferret cidr 10.20.0.0/16 --split 18

# Offline WireGuard / PPPoE / OpenVPN / Tailscale MTU & MSS calculator
ipferret mtu --link pppoe --tunnel wireguard
```

### Example Terminal Output

```text
$ ipferret cidr 10.20.0.0/16 --split 18
Split 10.20.0.0/16 → 4 × /18 subnets:
  10.20.0.0/18         10.20.0.1 – 10.20.63.254          usable: 16382 (AWS VPC: 16379)
  10.20.64.0/18        10.20.64.1 – 10.20.127.254        usable: 16382 (AWS VPC: 16379)
  10.20.128.0/18       10.20.128.1 – 10.20.191.254       usable: 16382 (AWS VPC: 16379)
  10.20.192.0/18       10.20.192.1 – 10.20.255.254       usable: 16382 (AWS VPC: 16379)

$ ipferret mtu --link pppoe --tunnel wireguard
Physical Link   PPPoE (DSL / Fiber) (1492 B)
Tunnel          WireGuard over IPv4 (-60 B · 20B IPv4 + 8B UDP + 32B WireGuard header/auth tag)
Safe Tunnel MTU 1432 [MTU = 1432]
Safe TCP MSS    1392 B (IPv4) · 1372 B (IPv6)
Max DF Payload  1404 B
  macOS    ping -D -s 1404 -c 3 1.1.1.1
  Linux    ping -M do -s 1404 -c 3 1.1.1.1
  Windows  ping -f -l 1404 -n 3 1.1.1.1
```

Every command supports `--json` (`-j`) for piping straight into `jq`:

```bash
ipferret lookup 8.8.8.8 --json | jq '.asn'
```

---

## Pure `curl` One-Liners (No Node Required)

Every interactive tool on [IPFerret.com](https://ipferret.com/tools) is backed by a CORS-enabled public endpoint:

```bash
curl -fsSL https://ipferret.com/ip
curl -fsSL https://ipferret.com/json | jq
curl -fsSL 'https://ipferret.com/api/dns?name=example.com&type=TXT' | jq
curl -fsSL https://ipferret.com/api/whois/1.1.1.1 | jq
curl -fsSL https://ipferret.com/api/headers | jq
```

---

## Web Companion Tools on IPFerret.com

Prefer an interactive browser view or shareable link?

- **[What Is My IP & Connection Inspector](https://ipferret.com/)** — Public IPv4/IPv6, ASN, ISP, and server-rendered world map
- **[Visual VPC & VLAN Subnet Splitter](https://ipferret.com/subnet-splitter)** — Divide/join CIDR blocks visually and export to Terraform, JSON, CSV, or Markdown
- **[WireGuard & VPN MTU / MSS Calculator](https://ipferret.com/mtu-calculator)** — Fix PMTUD blackholes and generate OS-specific `ping` DF commands
- **[DNS Leak Test & Guide](https://ipferret.com/dns-leak-test)** — Live routing & DoH resolver probe
- **[WebRTC Leak Test](https://ipferret.com/webrtc-leak-test)** — Inspect browser ICE candidates behind a VPN
- **[Visual Traceroute (`host:port`)](https://ipferret.com/visual-traceroute)** — Pinpoint packet loss across home Wi-Fi, ISP, transit, or destination servers
- **[Port Checker](https://ipferret.com/port-checker)** & **[SSL / TLS Grading](https://ipferret.com/tls)**
- **[Full Network Toolkit (30+ Tools) & 47+ Plain-English Guides](https://ipferret.com/tools)**

---

## Self-Hosted Override

Point the CLI at your own self-hosted IPFerret instance via `IPFERRET_BASE_URL`:

```bash
IPFERRET_BASE_URL=https://ip.example.internal npx github:liquidmonks/ipferret-cli
```

## License

MIT © [Liquid Monks](https://ipferret.com/about)
