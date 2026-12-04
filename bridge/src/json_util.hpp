#pragma once

#include <cstdio>
#include <string>
#include <string_view>

namespace json_util {

inline void append_escaped(std::string& out, std::string_view text) {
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
    append_escaped(out, status);
    out.append(",\"title\":");
    append_escaped(out, title);
    out.append(",\"artist\":");
    append_escaped(out, artist);
    out.append(",\"album\":");
    append_escaped(out, album);
    out.append(",\"cover\":");
    append_escaped(out, cover);

    char num[64];
    if (position < 0.0) position = 0.0;
    if (duration < 0.0) duration = 0.0;
    std::snprintf(num, sizeof(num), ",\"position\":%.2f,\"duration\":%.2f}", position, duration);
    out.append(num);
    return out;
}

} // namespace json_util
