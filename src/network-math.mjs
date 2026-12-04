/**
 * Offline CIDR, subnet splitting, and tunnel MTU/MSS calculators for IPFerret CLI.
 * Zero external dependencies; supports both IPv4 (32-bit) and IPv6 (128-bit) via BigInt.
 */

const IPV4_BITS = 32n;
const IPV6_BITS = 128n;

export const LINK_MTUS = {
  ethernet: { label: 'Ethernet (Standard)', bytes: 1500 },
  pppoe: { label: 'PPPoE (DSL / Fiber)', bytes: 1492 },
  lte: { label: 'Cellular (LTE / 5G)', bytes: 1428 },
  jumbo: { label: 'Jumbo Frames', bytes: 9000 },
};

export const TUNNEL_OVERHEADS = {
  none: { label: 'No Tunnel (Direct)', bytes: 0, note: 'Raw link MTU with no tunnel encapsulation' },
  wireguard: { label: 'WireGuard over IPv4', bytes: 60, note: '20B IPv4 + 8B UDP + 32B WireGuard header/auth tag' },
  'wireguard-v6': { label: 'WireGuard over IPv6', bytes: 80, note: '40B IPv6 + 8B UDP + 32B WireGuard header/auth tag' },
  tailscale: { label: 'Tailscale (Direct WireGuard)', bytes: 60, fixedMtu: 1280, note: 'WireGuard over IPv4 is 60B, but Tailscale pins tailscale0 to 1280 (the IPv6 minimum) on every path' },
  'openvpn-udp': { label: 'OpenVPN (UDP, AES-GCM)', bytes: 52, note: '20B IPv4 + 8B UDP + 4B opcode/peer-id + 4B packet ID + 16B AES-GCM tag (CBC+HMAC adds roughly 20-40B more)' },
  'ipsec-natt': { label: 'IPsec IKEv2 (ESP + NAT-T)', bytes: 65, note: '20B IPv4 + 8B UDP NAT-T + 8B ESP + 8B GCM IV + up to 3B pad + 2B trailer + 16B ICV (worst-case padding)' },
  gre: { label: 'GRE over IPv4', bytes: 24, note: '20B outer IPv4 + 4B GRE header' },
  vxlan: { label: 'VXLAN over IPv4', bytes: 50, note: '20B outer IPv4 + 8B UDP + 8B VXLAN + 14B inner Ethernet' },
};

export function parseIpv4(ip) {
  const parts = String(ip).trim().split('.');
  if (parts.length !== 4) throw new Error(`Invalid IPv4 address: ${ip}`);
  let value = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) throw new Error(`Invalid IPv4 octet in: ${ip}`);
    const n = Number(part);
    if (n < 0 || n > 255) throw new Error(`IPv4 octet out of range in: ${ip}`);
    value = (value << 8n) | BigInt(n);
  }
  return value;
}

export function formatIpv4(num) {
  const parts = [];
  for (let shift = 24n; shift >= 0n; shift -= 8n) {
    parts.push(String(Number((num >> shift) & 0xffn)));
  }
  return parts.join('.');
}

export function parseIpv6(ip) {
  const raw = String(ip).trim().toLowerCase();
  if (!raw || raw.split('::').length > 2) {
    throw new Error(`Invalid IPv6 address: ${ip}`);
  }
  const [leftRaw, rightRaw] = raw.split('::');
  const left = leftRaw ? leftRaw.split(':') : [];
  const right = rightRaw !== undefined ? (rightRaw ? rightRaw.split(':') : []) : null;

  // Support trailing IPv4-mapped quad e.g. ::ffff:192.0.2.128
  const expandGroups = (groups) => {
    const out = [];
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      if (g.includes('.')) {
        const v4 = parseIpv4(g);
        out.push(((v4 >> 16n) & 0xffffn).toString(16));
        out.push((v4 & 0xffffn).toString(16));
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(g)) throw new Error(`Invalid IPv6 hextet "${g}" in: ${ip}`);
        out.push(g);
      }
    }
    return out;
  };

  const leftGroups = expandGroups(left);
  let full;
  if (right !== null) {
    const rightGroups = expandGroups(right);
    const missing = 8 - (leftGroups.length + rightGroups.length);
    if (missing < 1) throw new Error(`Invalid compressed IPv6 address: ${ip}`);
    full = [...leftGroups, ...Array(missing).fill('0'), ...rightGroups];
  } else {
    if (leftGroups.length !== 8) throw new Error(`Invalid IPv6 address (expected 8 hextets): ${ip}`);
    full = leftGroups;
  }

  let value = 0n;
  for (const g of full) {
    value = (value << 16n) | BigInt(parseInt(g, 16));
  }
  return value;
}

export function formatIpv6(num) {
  const groups = [];
  for (let shift = 112n; shift >= 0n; shift -= 16n) {
    groups.push(Number((num >> shift) & 0xffffn).toString(16));
  }
  // RFC 5952 longest zero-run compression
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (groups[i] === '0') {
      if (curStart === -1) curStart = i;
      curLen++;
      if (curLen > bestLen && curLen >= 2) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestStart === -1) return groups.join(':');
  const head = groups.slice(0, bestStart).join(':');
  const tail = groups.slice(bestStart + bestLen).join(':');
  if (!head && !tail) return '::';
  if (!head) return `::${tail}`;
  if (!tail) return `${head}::`;
  return `${head}::${tail}`;
}

export function calculateCidr(cidrInput) {
  const raw = String(cidrInput).trim();
  const slashIdx = raw.indexOf('/');
  if (slashIdx === -1) throw new Error(`Expected CIDR notation like 10.0.0.0/16 or 2001:db8::/48, got: ${cidrInput}`);
  const addrStr = raw.slice(0, slashIdx).trim();
  const prefixStr = raw.slice(slashIdx + 1).trim();
  if (!/^\d+$/.test(prefixStr)) throw new Error(`Invalid prefix length in CIDR: ${cidrInput}`);

  const isV6 = addrStr.includes(':');
  const totalBits = isV6 ? IPV6_BITS : IPV4_BITS;
  const prefix = BigInt(prefixStr);
  if (prefix < 0n || prefix > totalBits) {
    throw new Error(`Prefix /${prefixStr} out of range for ${isV6 ? 'IPv6' : 'IPv4'}`);
  }

  const parsed = isV6 ? parseIpv6(addrStr) : parseIpv4(addrStr);
  const hostBits = totalBits - prefix;
  const allOnes = (1n << totalBits) - 1n;
  const mask = prefix === 0n ? 0n : (allOnes << hostBits) & allOnes;
  const network = parsed & mask;
  const last = network | (~mask & allOnes);
  const totalAddresses = 1n << hostBits;
  const fmt = isV6 ? formatIpv6 : formatIpv4;

  if (isV6) {
    return {
      input: raw,
      version: 'v6',
      cidr: `${fmt(network)}/${prefix}`,
      networkAddress: fmt(network),
      lastAddress: fmt(last),
      prefixLength: Number(prefix),
      totalAddresses: totalAddresses.toString(),
      usableStandard: totalAddresses.toString(),
      usableAwsVpc: totalAddresses > 5n ? (totalAddresses - 5n).toString() : '0',
    };
  }

  let firstUsable = network;
  let lastUsable = last;
  let usableStandard = 0n;
  if (prefix === 32n) {
    usableStandard = 1n;
  } else if (prefix === 31n) {
    usableStandard = 2n; // RFC 3021 point-to-point
  } else {
    firstUsable = network + 1n;
    lastUsable = last - 1n;
    usableStandard = totalAddresses - 2n;
  }
  const usableAws = totalAddresses > 5n ? totalAddresses - 5n : 0n;

  return {
    input: raw,
    version: 'v4',
    cidr: `${fmt(network)}/${prefix}`,
    networkAddress: fmt(network),
    broadcastAddress: fmt(last),
    netmask: fmt(mask),
    wildcardMask: fmt(~mask & allOnes),
    firstUsable: fmt(firstUsable),
    lastUsable: fmt(lastUsable),
    prefixLength: Number(prefix),
    totalAddresses: totalAddresses.toString(),
    usableStandard: usableStandard.toString(),
    usableAwsVpc: usableAws.toString(),
  };
}

export function splitCidr(cidrInput, targetPrefixInput) {
  const base = calculateCidr(cidrInput);
  const isV6 = base.version === 'v6';
  const totalBits = isV6 ? 128 : 32;
  const targetPrefix = Number(targetPrefixInput);
  if (!Number.isInteger(targetPrefix) || targetPrefix <= base.prefixLength || targetPrefix > totalBits) {
    throw new Error(`Target split prefix /${targetPrefixInput} must be greater than /${base.prefixLength} and <= /${totalBits}`);
  }
  const delta = targetPrefix - base.prefixLength;
  if (delta > 10) {
    throw new Error(`Refusing to generate >1024 subnets in terminal output (requested 2^${delta})`);
  }
  const count = 1 << delta;
  const step = 1n << BigInt(totalBits - targetPrefix);
  const start = isV6 ? parseIpv6(base.networkAddress) : parseIpv4(base.networkAddress);
  const fmt = isV6 ? formatIpv6 : formatIpv4;
  const subnets = [];
  for (let i = 0; i < count; i++) {
    const net = start + BigInt(i) * step;
    subnets.push(calculateCidr(`${fmt(net)}/${targetPrefix}`));
  }
  return { base: base.cidr, targetPrefix, count, subnets };
}

export function calculateMtu({ link = 'ethernet', tunnel = 'wireguard' } = {}) {
  let linkMtu;
  let linkLabel;
  if (typeof link === 'number' || /^\d+$/.test(String(link))) {
    linkMtu = Number(link);
    linkLabel = `Custom Link (${linkMtu} B)`;
  } else {
    const preset = LINK_MTUS[String(link).toLowerCase()];
    if (!preset) {
      throw new Error(`Unknown link preset "${link}". Choose: ${Object.keys(LINK_MTUS).join(', ')} or byte value.`);
    }
    linkMtu = preset.bytes;
    linkLabel = preset.label;
  }
  if (linkMtu < 576 || linkMtu > 9216) {
    throw new Error(`Link MTU ${linkMtu} out of realistic IPv4/IPv6 bounds (576..9216)`);
  }

  const tunKey = String(tunnel).toLowerCase();
  const tun = TUNNEL_OVERHEADS[tunKey];
  if (!tun) {
    throw new Error(`Unknown tunnel "${tunnel}". Choose: ${Object.keys(TUNNEL_OVERHEADS).join(', ')}`);
  }

  const pathMtu = linkMtu - tun.bytes;
  const recommendedMtu = tun.fixedMtu ? Math.min(tun.fixedMtu, pathMtu) : pathMtu;
  const ipv4TcpMss = recommendedMtu - 40;
  const ipv6TcpMss = recommendedMtu - 60;
  const maxPingPayloadIpv4 = recommendedMtu - 28; // 20B IPv4 + 8B ICMP

  return {
    link: linkLabel,
    linkMtu,
    tunnel: tun.label,
    tunnelOverheadBytes: tun.bytes,
    overheadBreakdown: tun.note,
    recommendedMtu,
    ipv4TcpMss,
    ipv6TcpMss,
    maxPingPayloadIpv4,
    commands: {
      macos: `ping -D -s ${maxPingPayloadIpv4} -c 3 1.1.1.1`,
      linux: `ping -M do -s ${maxPingPayloadIpv4} -c 3 1.1.1.1`,
      windows: `ping -f -l ${maxPingPayloadIpv4} -n 3 1.1.1.1`,
      wireguardConfig: tunKey.startsWith('wireguard') || tunKey === 'tailscale' ? `MTU = ${recommendedMtu}` : null,
    },
  };
}
