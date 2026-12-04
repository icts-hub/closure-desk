cmake_minimum_required(VERSION 3.16)
project(blog_smtc_bridge_linux LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

find_package(PkgConfig REQUIRED)
pkg_check_modules(DBUS REQUIRED dbus-1)

add_executable(bridge-linux
    src/main.cpp
    src/mpris.cpp
    src/ws_server.cpp
)

target_include_directories(bridge-linux PRIVATE src ${DBUS_INCLUDE_DIRS})
target_link_libraries(bridge-linux PRIVATE ${DBUS_LIBRARIES} pthread)

target_compile_definitions(bridge-linux PRIVATE
    BLOG_ALLOWED_ORIGIN="https://icts-blog.pages.dev"
)

if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
    target_compile_options(bridge-linux PRIVATE
        -Wall -Wextra
        $<$<CONFIG:Release>:-Os -flto -ffunction-sections -fdata-sections -fno-rtti>
    )
    target_link_options(bridge-linux PRIVATE
        $<$<CONFIG:Release>:-flto -Wl,--gc-sections -s>
    )
endif()
