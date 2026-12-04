import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateCidr, calculateMtu, splitCidr } from '../src/network-math.mjs';
import { runCli } from '../bin/ipferret.mjs';

test('calculateCidr computes IPv4 standard and AWS VPC usable host counts', () => {
  const r = calculateCidr('10.0.14.99/24');
  assert.equal(r.cidr, '10.0.14.0/24');
  assert.equal(r.networkAddress, '10.0.14.0');
  assert.equal(r.broadcastAddress, '10.0.14.255');
  assert.equal(r.netmask, '255.255.255.0');
  assert.equal(r.firstUsable, '10.0.14.1');
  assert.equal(r.lastUsable, '10.0.14.254');
  assert.equal(r.usableStandard, '254');
  assert.equal(r.usableAwsVpc, '251');
});

test('calculateCidr supports RFC 3021 /31 and IPv6 RFC 5952 compression', () => {
  const p2p = calculateCidr('172.16.0.10/31');
  assert.equal(p2p.usableStandard, '2');
  assert.equal(p2p.usableAwsVpc, '0');

  const v6 = calculateCidr('2001:0db8:0000:0000:abcd::1/48');
  assert.equal(v6.cidr, '2001:db8::/48');
  assert.equal(v6.lastAddress, '2001:db8:0:ffff:ffff:ffff:ffff:ffff');
});

test('splitCidr carves /16 into four /18 VPC subnets cleanly', () => {
  const res = splitCidr('10.20.0.0/16', 18);
  assert.equal(res.count, 4);
  assert.deepEqual(
    res.subnets.map((s) => s.cidr),
    ['10.20.0.0/18', '10.20.64.0/18', '10.20.128.0/18', '10.20.192.0/18'],
  );
  assert.equal(res.subnets[0].usableAwsVpc, '16379');
});

test('calculateMtu computes WireGuard over PPPoE MTU, MSS, and DF ping commands', () => {
  const m = calculateMtu({ link: 'pppoe', tunnel: 'wireguard' });
  assert.equal(m.linkMtu, 1492);
  assert.equal(m.tunnelOverheadBytes, 60);
  assert.equal(m.recommendedMtu, 1432);
  assert.equal(m.ipv4TcpMss, 1392);
  assert.equal(m.ipv6TcpMss, 1372);
  assert.equal(m.maxPingPayloadIpv4, 1404);
  assert.match(m.commands.macos, /ping -D -s 1404/);
  assert.equal(m.commands.wireguardConfig, 'MTU = 1432');
});

test('CLI offline commands and live IPFerret API integration succeed', async () => {
  const lines = [];
  const codeCidr = await runCli(['cidr', '192.168.1.0/24', '--split', '26', '--json'], {
    out: (s) => lines.push(s),
    err: () => {},
    isTTY: false,
  });
  assert.equal(codeCidr, 0);
  const parsedSplit = JSON.parse(lines.join('\n'));
  assert.equal(parsedSplit.count, 4);

  const liveLines = [];
  const codeLive = await runCli(['lookup', '8.8.8.8', '--json'], {
    out: (s) => liveLines.push(s),
    err: () => {},
    isTTY: false,
  });
  assert.equal(codeLive, 0);
  const liveJson = JSON.parse(liveLines.join('\n'));
  assert.equal(liveJson.ip, '8.8.8.8');
  assert.equal(liveJson.asn?.asn, 'AS15169');
});

test('calculateMtu matches the web calculator for OpenVPN, IPsec and Tailscale', () => {
  assert.equal(calculateMtu({ link: 'ethernet', tunnel: 'openvpn-udp' }).recommendedMtu, 1448);
  assert.equal(calculateMtu({ link: 'ethernet', tunnel: 'ipsec-natt' }).recommendedMtu, 1435);
  assert.equal(calculateMtu({ link: 'ethernet', tunnel: 'tailscale' }).recommendedMtu, 1280);
  assert.equal(calculateMtu({ link: 1300, tunnel: 'tailscale' }).recommendedMtu, 1240);
});
