#pragma once

#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string>
#include <string_view>

namespace codec {

// 零依赖精简 SHA-1（RFC 3174），仅用于 RFC 6455 WebSocket 握手
inline void sha1(const uint8_t* data, size_t len, uint8_t out[20]) {
    uint32_t h0 = 0x67452301u, h1 = 0xEFCDAB89u, h2 = 0x98BADCFEu, h3 = 0x10325476u, h4 = 0xC3D2E1F0u;
    auto rol = [](uint32_t v, unsigned n) -> uint32_t { return (v << n) | (v >> (32u - n)); };

    size_t padded_len = ((len + 9 + 63) / 64) * 64;
    std::string msg(padded_len, '\0');
    if (len > 0) std::memcpy(msg.data(), data, len);
    msg[len] = static_cast<char>(0x80);
    uint64_t bits = static_cast<uint64_t>(len) * 8u;
    for (int i = 0; i < 8; ++i) {
        msg[padded_len - 8 + i] = static_cast<char>((bits >> (56 - i * 8)) & 0xFFu);
    }

    uint32_t w[80];
    for (size_t off = 0; off < padded_len; off += 64) {
        const auto* b = reinterpret_cast<const uint8_t*>(msg.data() + off);
        for (int i = 0; i < 16; ++i) {
            w[i] = (uint32_t(b[i * 4]) << 24) | (uint32_t(b[i * 4 + 1]) << 16) |
                   (uint32_t(b[i * 4 + 2]) << 8) | uint32_t(b[i * 4 + 3]);
        }
        for (int i = 16; i < 80; ++i) w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);

        uint32_t a = h0, bb = h1, c = h2, d = h3, e = h4;
        for (int i = 0; i < 80; ++i) {
            uint32_t f, k;
            if (i < 20)      { f = (bb & c) | ((~bb) & d); k = 0x5A827999u; }
            else if (i < 40) { f = bb ^ c ^ d;             k = 0x6ED9EBA1u; }
            else if (i < 60) { f = (bb & c) | (bb & d) | (c & d); k = 0x8F1BBCDCu; }
            else             { f = bb ^ c ^ d;             k = 0xCA62C1D6u; }
            uint32_t tmp = rol(a, 5) + f + e + k + w[i];
            e = d; d = c; c = rol(bb, 30); bb = a; a = tmp;
        }
        h0 += a; h1 += bb; h2 += c; h3 += d; h4 += e;
    }

    uint32_t hs[5] = {h0, h1, h2, h3, h4};
    for (int i = 0; i < 5; ++i) {
        out[i * 4 + 0] = static_cast<uint8_t>((hs[i] >> 24) & 0xFFu);
        out[i * 4 + 1] = static_cast<uint8_t>((hs[i] >> 16) & 0xFFu);
        out[i * 4 + 2] = static_cast<uint8_t>((hs[i] >> 8) & 0xFFu);
        out[i * 4 + 3] = static_cast<uint8_t>(hs[i] & 0xFFu);
    }
}

inline std::string base64_encode(const uint8_t* data, size_t len) {
    static constexpr char kTab[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out;
    out.reserve(((len + 2) / 3) * 4);
    for (size_t i = 0; i < len; i += 3) {
        uint32_t v = uint32_t(data[i]) << 16;
        if (i + 1 < len) v |= uint32_t(data[i + 1]) << 8;
        if (i + 2 < len) v |= uint32_t(data[i + 2]);
        out.push_back(kTab[(v >> 18) & 0x3Fu]);
        out.push_back(kTab[(v >> 12) & 0x3Fu]);
        out.push_back(i + 1 < len ? kTab[(v >> 6) & 0x3Fu] : '=');
        out.push_back(i + 2 < len ? kTab[v & 0x3Fu] : '=');
    }
    return out;
}

inline void append_json_escaped(std::string& out, std::string_view text) {
    out.push_back('"');
    for (unsigned char c : text) {
        switch (c) {
            case '"':  out.append("\\\""); break;
            case '\\': out.append("\\\\"); break;
            case '\b': out.append("\\b");  break;
            case '\f': out.append("\\f");  break;
            case '\n': out.append("\\n");  break;
            case '\r': out.append("\\r");  break;
            case '\t': out.append("\\t");  break;
            default:
                if (c < 0x20) {
                    char buf[8];
                    std::snprintf(buf, sizeof(buf), "\\u%04x", static_cast<unsigned int>(c));
                    out.append(buf);
                } else {
                    out.push_back(static_cast<char>(c));
                }
                break;
        }
    }
    out.push_back('"');
}

inline std::string build_smtc_payload(
    std::string_view status,
    std::string_view title,
    std::string_view artist,
    std::string_view album,
    std::string_view cover,
    double position,
    double duration
) {
    std::string out;
    out.reserve(160 + title.size() + artist.size() + album.size() + cover.size());
    out.append("{\"status\":");
    append_json_escaped(out, status);
    out.append(",\"title\":");
    append_json_escaped(out, title);
    out.append(",\"artist\":");
    append_json_escaped(out, artist);
    out.append(",\"album\":");
    append_json_escaped(out, album);
    out.append(",\"cover\":");
    append_json_escaped(out, cover);
    char num[64];
    if (position < 0.0) position = 0.0;
    if (duration < 0.0) duration = 0.0;
    std::snprintf(num, sizeof(num), ",\"position\":%.2f,\"duration\":%.2f}", position, duration);
    out.append(num);
    return out;
}

} // namespace codec
