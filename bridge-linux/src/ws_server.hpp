#pragma once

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
    void handle_client(int fd);
    static bool perform_handshake(int fd);
    static bool is_origin_allowed(std::string_view origin);
    static bool send_all(int fd, const char* data, size_t len);
    static bool recv_exact(int fd, char* buf, size_t len);
    static bool send_frame(int fd, uint8_t opcode, const char* data, size_t len);
    void remove_client(int fd);

    uint16_t port_;
    CommandCallback on_command_;
    ConnCountCallback on_conn_count_;
    InitialPayloadProvider initial_payload_;

    int listen_fd_ = -1;
    std::atomic<bool> running_{false};
    std::atomic<int> active_conns_{0};
    std::thread accept_thread_;

    std::mutex clients_mu_;
    std::vector<int> clients_;
};
