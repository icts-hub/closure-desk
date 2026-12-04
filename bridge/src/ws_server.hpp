#pragma once

#include <winsock2.h>
#include <atomic>
#include <cstdint>
#include <functional>
#include <mutex>
#include <string>
#include <string_view>
#include <thread>
#include <vector>

class WsServer {
public:
    using CommandCallback = std::function<void(std::string_view)>;
    using ConnCountCallback = std::function<void(int)>;
    using InitialPayloadProvider = std::function<std::string()>;

    WsServer(
        uint16_t port,
        CommandCallback on_command,
        ConnCountCallback on_conn_count,
        InitialPayloadProvider initial_payload
    );
    ~WsServer();

    bool start();
    void stop();
    void broadcast_text(std::string_view payload);
    int active_connections() const { return active_conns_.load(std::memory_order_relaxed); }

private:
    void accept_loop();
    void handle_client(SOCKET sock);
    static bool perform_handshake(SOCKET sock);
    static bool is_origin_allowed(std::string_view origin);
    static bool compute_accept_key(std::string_view ws_key, std::string& out_accept);
    static bool send_all(SOCKET sock, const char* data, size_t len);
    static bool recv_exact(SOCKET sock, char* buf, size_t len);
    static bool send_frame(SOCKET sock, uint8_t opcode, const char* data, size_t len);
    void remove_client(SOCKET sock);

    uint16_t port_;
    CommandCallback on_command_;
    ConnCountCallback on_conn_count_;
    InitialPayloadProvider initial_payload_;

    SOCKET listen_sock_ = INVALID_SOCKET;
    std::atomic<bool> running_{false};
    std::atomic<int> active_conns_{0};
    std::thread accept_thread_;

    std::mutex clients_mu_;
    std::vector<SOCKET> clients_;
};
