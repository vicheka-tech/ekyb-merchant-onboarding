/**
 * Builds a static KHQR payload (EMVCo merchant-presented QR, Bakong profile).
 * Format: ID(2) + LEN(2) + VALUE, CRC16-CCITT (0xFFFF) in tag 63.
 */
function tlv(id: string, value: string) {
  return id + String(value.length).padStart(2, "0") + value;
}

export function crc16(s: string) {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function buildKhqr(opts: { bakongAccountId: string; merchantId: string; merchantName: string; city: string; mcc?: string; currency?: "USD" | "KHR"; bank?: string }) {
  const ascii = (s: string, n: number) => s.normalize("NFKD").replace(/[^\x20-\x7E]/g, "").slice(0, n);
  const account = tlv("00", ascii(opts.bakongAccountId, 32)) + tlv("01", opts.merchantId) + tlv("02", ascii(opts.bank ?? "DEMO BANK", 32));
  let payload =
    tlv("00", "01") +
    tlv("01", "11") +
    tlv("30", account) +
    tlv("52", opts.mcc ?? "5999") +
    tlv("53", opts.currency === "KHR" ? "116" : "840") +
    tlv("58", "KH") +
    tlv("59", ascii(opts.merchantName, 25)) +
    tlv("60", ascii(opts.city, 15)) +
    tlv("99", tlv("00", String(Date.now())));
  payload += "6304";
  return payload + crc16(payload);
}
