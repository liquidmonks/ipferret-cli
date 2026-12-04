# IPFerret CLI (`ipferret`)

Fast, **zero-dependency** terminal CLI for inspecting public IPs, ASN & geolocation, DNS-over-HTTPS records, cross-RIR RDAP WHOIS, outbound HTTP headers, CIDR subnet splits, and WireGuard / PPPoE path MTU — powered by **[IPFerret.com](https://ipferret.com)**.

- **Zero runtime dependencies** (pure Node.js 18+ ESM + native `fetch` & `BigInt`)
- **Privacy-first**: No accounts, no API keys, no fingerprinting, and raw IPs are never stored in a database ([Privacy Policy](https://ipferret.com/privacy))
- **Offline math built in**: `cidr` subnet splitting (including AWS VPC `-5` host math & IPv6) and `mtu` tunnel overhead calculation run 100% locally with zero network calls

---

## Quick Start (Zero Install)

Run directly with `npx`:

```bash
# Sniff out your public IPv4/IPv6, ASN, ISP, and approximate location
npx github:liquidmonks/ipferret-cli

# Bare IP only (handy for shell scripts, firewall rules, and CI logs)
npx github:liquidmonks/ipferret-cli ip --plain

# Batch IP + ASN + Cloud provider lookup (1 to 100 IPs)
npx github:liquidmonks/ipferret-cli lookup 1.1.1.1 8.8.8.8 2606:4700:4700::1111

# DNS-over-HTTPS lookup (A, AAAA, MX, TXT, NS, CNAME, SOA, CAA, PTR, SRV)
npx github:liquidmonks/ipferret-cli dns cloudflare.com MX

# Live cross-RIR RDAP registration & abuse contact lookup
npx github:liquidmonks/ipferret-cli whois 1.1.1.1

# Offline CIDR calculator & VPC subnet splitter (IPv4 + IPv6)
npx github:liquidmonks/ipferret-cli cidr 10.20.0.0/16 --split 18

# Offline WireGuard / PPPoE / OpenVPN / Tailscale MTU & MSS calculator
npx github:liquidmonks/ipferret-cli mtu --link pppoe --tunnel wireguard
```

Every command supports `--json` (`-j`) for piping straight into `jq`:

```bash
npx github:liquidmonks/ipferret-cli lookup 8.8.8.8 --json | jq '.asn'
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
