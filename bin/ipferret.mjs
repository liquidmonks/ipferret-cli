#!/usr/bin/env node
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  fetchDns,
  fetchHeaders,
  fetchLookup,
  fetchMyIp,
  fetchWhois,
} from '../src/client.mjs';
import {
  LINK_MTUS,
  TUNNEL_OVERHEADS,
  calculateCidr,
  calculateMtu,
  splitCidr,
} from '../src/network-math.mjs';

const VERSION = '1.0.0';

function makeStyler(enabled) {
  const wrap = (code) => (s) => (enabled ? `\x1b[${code}m${s}\x1b[0m` : String(s));
  return {
    bold: wrap('1'),
    cyan: wrap('36'),
    green: wrap('32'),
    yellow: wrap('33'),
    dim: wrap('2'),
    red: wrap('31'),
  };
}

export function parseArgs(argv) {
  const positional = [];
  const flags = {
    json: false,
    plain: false,
    noColor: Boolean(process.env.NO_COLOR),
    help: false,
    version: false,
    split: null,
    link: 'ethernet',
    tunnel: 'wireguard',
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json' || a === '-j') flags.json = true;
    else if (a === '--plain' || a === '-p') flags.plain = true;
    else if (a === '--no-color') flags.noColor = true;
    else if (a === '--help' || a === '-h') flags.help = true;
    else if (a === '--version' || a === '-v') flags.version = true;
    else if (a === '--split' && argv[i + 1]) flags.split = argv[++i];
    else if (a.startsWith('--split=')) flags.split = a.slice('--split='.length);
    else if (a === '--link' && argv[i + 1]) flags.link = argv[++i];
    else if (a.startsWith('--link=')) flags.link = a.slice('--link='.length);
    else if (a === '--tunnel' && argv[i + 1]) flags.tunnel = argv[++i];
    else if (a.startsWith('--tunnel=')) flags.tunnel = a.slice('--tunnel='.length);
    else positional.push(a);
  }

  return { command: positional[0] || 'ip', args: positional.slice(1), flags };
}

function renderHelp(c) {
  return [
    `${c.bold(c.cyan('IPFerret CLI'))} ${c.dim(`v${VERSION}`)} — Sniff out IPs, DNS, RDAP, subnets & MTU from your terminal`,
    `${c.dim('Web toolkit & docs: https://ipferret.com/cli')}`,
    '',
    c.bold('Usage:'),
    '  npx github:liquidmonks/ipferret-cli [command] [options]',
    '',
    c.bold('Commands:'),
    '  ip                         Show your public IPv4/IPv6, ASN, ISP, and approximate geo (default)',
    '  lookup <ip...>             Look up 1 to 100 IPv4/IPv6 addresses (ASN, geo, cloud provider)',
    '  dns <domain> [type]        Resolve A, AAAA, MX, TXT, NS, CNAME, SOA, CAA, PTR, SRV over DoH',
    '  whois <ip>                 Live cross-RIR RDAP registration & abuse contact lookup',
    '  headers                    Inspect outbound HTTP headers seen by remote servers',
    '  cidr <cidr> [--split N]    Offline IPv4/IPv6 subnet calculator & visual CIDR splitter',
    '  mtu [--link L --tunnel T]  Offline VPN/tunnel MTU, TCP MSS & DF-ping payload calculator',
    '',
    c.bold('Options:'),
    '  -j, --json                 Emit raw JSON for jq / scripts',
    '  -p, --plain                Emit bare IP address only (for `ip` command)',
    '      --split <prefix>       Split CIDR block into /<prefix> child subnets (with `cidr`)',
    `      --link <preset|bytes>  ${Object.keys(LINK_MTUS).join(' | ')} | <bytes> (default: ethernet)`,
    `      --tunnel <preset>      ${Object.keys(TUNNEL_OVERHEADS).join(' | ')} (default: wireguard)`,
    '      --no-color             Disable ANSI colors',
    '  -h, --help                 Show this help message',
    '  -v, --version              Print CLI version',
    '',
    c.bold('Examples:'),
    '  npx github:liquidmonks/ipferret-cli',
    '  npx github:liquidmonks/ipferret-cli lookup 1.1.1.1 8.8.8.8',
    '  npx github:liquidmonks/ipferret-cli dns cloudflare.com MX',
    '  npx github:liquidmonks/ipferret-cli cidr 10.0.0.0/16 --split 18',
    '  npx github:liquidmonks/ipferret-cli mtu --link pppoe --tunnel wireguard',
  ].join('\n');
}

function formatLocation(geo) {
  if (!geo) return '—';
  return [geo.city, geo.region, geo.countryCode].filter(Boolean).join(', ') || '—';
}

function renderIpRecord(rec, c) {
  const lines = [
    `${c.bold('Public IP')}   ${c.green(rec.ip)} ${c.dim(`(${rec.version || 'ip'})`)}`,
    `${c.bold('ASN / ISP')}   ${rec.asn ? `${c.cyan(rec.asn.asn)} · ${rec.asn.name}` : '—'}`,
    `${c.bold('Location')}    ${formatLocation(rec.geo)}${rec.geo?.timezone ? c.dim(` (${rec.geo.timezone})`) : ''}`,
  ];
  if (rec.cloud?.name) {
    lines.push(`${c.bold('Cloud/CDN')}   ${c.yellow(rec.cloud.name)} ${c.dim(`(${rec.cloud.type})`)}`);
  }
  if (rec.hostname) {
    lines.push(`${c.bold('Hostname')}    ${rec.hostname}`);
  }
  return lines.join('\n');
}

export async function runCli(argv = process.argv.slice(2), io = { out: console.log, err: console.error, isTTY: process.stdout.isTTY }) {
  const { command, args, flags } = parseArgs(argv);
  const c = makeStyler(Boolean(io.isTTY) && !flags.noColor && !flags.json && !flags.plain);

  if (flags.version) {
    io.out(VERSION);
    return 0;
  }
  if (flags.help || command === 'help') {
    io.out(renderHelp(c));
    return 0;
  }

  try {
    if (command === 'ip') {
      const data = await fetchMyIp();
      if (flags.json) io.out(JSON.stringify(data, null, 2));
      else if (flags.plain) io.out(data.ip);
      else io.out(renderIpRecord(data, c));
      return 0;
    }

    if (command === 'lookup') {
      const data = await fetchLookup(args);
      if (flags.json) {
        io.out(JSON.stringify(data, null, 2));
        return 0;
      }
      const list = Array.isArray(data.results) ? data.results : [data];
      io.out(list.map((r) => renderIpRecord(r, c)).join(`\n${c.dim('─'.repeat(48))}\n`));
      return 0;
    }

    if (command === 'dns') {
      const [domain, type = 'A'] = args;
      const data = await fetchDns(domain, type);
      if (flags.json) {
        io.out(JSON.stringify(data, null, 2));
        return 0;
      }
      io.out(`${c.bold(data.question?.name || domain)} ${c.cyan(data.question?.type || type)} · ${c.green(data.statusText || `status ${data.status}`)} ${c.dim(`(${data.elapsedMs ?? '?'} ms)`)}`);
      const answers = data.answers || [];
      if (answers.length === 0) {
        io.out(c.dim('  (no answer records)'));
      } else {
        for (const ans of answers) {
          io.out(`  ${c.cyan(String(ans.type).padEnd(6))} ${c.dim(`TTL ${String(ans.ttl).padEnd(6)}`)} ${ans.data}`);
        }
      }
      return 0;
    }

    if (command === 'whois' || command === 'rdap') {
      const data = await fetchWhois(args[0]);
      if (flags.json) {
        io.out(JSON.stringify(data, null, 2));
        return 0;
      }
      io.out([
        `${c.bold('Handle')}      ${c.cyan(data.handle || '—')}`,
        `${c.bold('Name')}        ${data.name || '—'}`,
        `${c.bold('CIDRs')}       ${(data.cidrs || []).join(', ') || '—'}`,
        `${c.bold('Country')}     ${data.country || '—'}`,
        `${c.bold('Registrant')}  ${data.registrant?.name || data.registrant?.handle || '—'}`,
        `${c.bold('Abuse')}       ${data.abuse?.email || '—'}`,
      ].join('\n'));
      return 0;
    }

    if (command === 'headers') {
      const data = await fetchHeaders();
      if (flags.json) {
        io.out(JSON.stringify(data, null, 2));
        return 0;
      }
      io.out(`${c.bold('Visible IP')}  ${c.green(data.ip)}`);
      for (const [k, v] of Object.entries(data.all || {})) {
        io.out(`  ${c.cyan(k.padEnd(22))} ${v}`);
      }
      return 0;
    }

    if (command === 'cidr' || command === 'subnet') {
      if (!args[0]) throw new Error('Provide a CIDR block (e.g. ipferret cidr 10.0.0.0/16 --split 18).');
      if (flags.split !== null) {
        const res = splitCidr(args[0], flags.split);
        if (flags.json) {
          io.out(JSON.stringify(res, null, 2));
          return 0;
        }
        io.out(`${c.bold('Split')} ${c.cyan(res.base)} → ${c.green(`${res.count} × /${res.targetPrefix}`)} subnets:`);
        for (const s of res.subnets) {
          const range = s.version === 'v4' ? `${s.firstUsable} – ${s.lastUsable}` : `${s.networkAddress} .. ${s.lastAddress}`;
          io.out(`  ${c.cyan(s.cidr.padEnd(20))} ${range.padEnd(33)} ${c.dim(`usable: ${s.usableStandard} (AWS VPC: ${s.usableAwsVpc})`)}`);
        }
        return 0;
      }
      const res = calculateCidr(args[0]);
      if (flags.json) {
        io.out(JSON.stringify(res, null, 2));
        return 0;
      }
      const rows = [
        `${c.bold('CIDR')}            ${c.cyan(res.cidr)}`,
        `${c.bold('Network')}         ${res.networkAddress}`,
      ];
      if (res.version === 'v4') {
        rows.push(
          `${c.bold('Broadcast')}       ${res.broadcastAddress}`,
          `${c.bold('Netmask')}         ${res.netmask} ${c.dim(`(wildcard ${res.wildcardMask})`)}`,
          `${c.bold('Usable Range')}    ${res.firstUsable} – ${res.lastUsable}`,
        );
      } else {
        rows.push(`${c.bold('Last Address')}    ${res.lastAddress}`);
      }
      rows.push(
        `${c.bold('Total Hosts')}     ${res.totalAddresses}`,
        `${c.bold('Usable Hosts')}    ${c.green(res.usableStandard)} ${c.dim(`(AWS VPC usable: ${res.usableAwsVpc})`)}`,
      );
      io.out(rows.join('\n'));
      return 0;
    }

    if (command === 'mtu') {
      const res = calculateMtu({ link: flags.link, tunnel: flags.tunnel });
      if (flags.json) {
        io.out(JSON.stringify(res, null, 2));
        return 0;
      }
      io.out([
        `${c.bold('Physical Link')}   ${res.link} (${res.linkMtu} B)`,
        `${c.bold('Tunnel')}          ${res.tunnel} (-${res.tunnelOverheadBytes} B · ${c.dim(res.overheadBreakdown)})`,
        `${c.bold('Safe Tunnel MTU')} ${c.green(`${res.recommendedMtu}`)} ${res.commands.wireguardConfig ? c.dim(`[${res.commands.wireguardConfig}]`) : ''}`,
        `${c.bold('Safe TCP MSS')}    ${res.ipv4TcpMss} B (IPv4) · ${res.ipv6TcpMss} B (IPv6)`,
        `${c.bold('Max DF Payload')}  ${res.maxPingPayloadIpv4} B`,
        `  ${c.cyan('macOS')}    ${res.commands.macos}`,
        `  ${c.cyan('Linux')}    ${res.commands.linux}`,
        `  ${c.cyan('Windows')}  ${res.commands.windows}`,
      ].join('\n'));
      return 0;
    }

    // Convenience: if user runs `ipferret 1.1.1.1` directly, treat as lookup or cidr
    if (command.includes('/')) {
      return runCli(['cidr', command, ...args], io);
    }
    if (/^[0-9a-fA-F:.]+$/.test(command) && (command.includes('.') || command.includes(':'))) {
      return runCli(['lookup', command, ...args], io);
    }

    throw new Error(`Unknown command "${command}". Run with --help for usage.`);
  } catch (err) {
    io.err(`${c.red('Error:')} ${err.message || err}`);
    return 1;
  }
}

let isDirectRun = false;
try {
  isDirectRun = Boolean(process.argv[1]) && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
} catch {
  isDirectRun = false;
}
if (isDirectRun) {
  runCli().then((code) => {
    process.exitCode = code;
  });
}
