cmake_minimum_required(VERSION 3.20)
cmake_policy(SET CMP0091 NEW)
project(blog_smtc_bridge LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:DebugDLL>")

add_executable(bridge WIN32
    src/main.cpp
    src/smtc.cpp
    src/ws_server.cpp
    res/bridge.rc
)

target_include_directories(bridge PRIVATE src)

target_compile_definitions(bridge PRIVATE
    UNICODE
    _UNICODE
    WIN32_LEAN_AND_MEAN
    NOMINMAX
    WINRT_LEAN_AND_MEAN
    BLOG_ALLOWED_ORIGIN="https://icts-blog.pages.dev"
)

if(MSVC)
    # 避免 CMake 默认 /O2 /MD 覆盖告警
    string(REGEX REPLACE "/O[12x]" "" CMAKE_CXX_FLAGS_RELEASE "${CMAKE_CXX_FLAGS_RELEASE}")
    string(REGEX REPLACE "/MD" "" CMAKE_CXX_FLAGS_RELEASE "${CMAKE_CXX_FLAGS_RELEASE}")

    # 极致体积优化：/O1 /Os + /GL + /Gy /Gw + 静态精简链接，使用 bridge.rc 内置的 asInvoker Manifest
    target_compile_options(bridge PRIVATE
        /W4
        /utf-8
        /EHsc
        $<$<CONFIG:Release>:/O1 /Os /GL /Gy /Gw /GR- /GS->
        $<$<CONFIG:Debug>:/Od /Zi>
    )
    target_link_options(bridge PRIVATE
        /SUBSYSTEM:WINDOWS
        /MANIFEST:NO
        $<$<CONFIG:Release>:/LTCG /OPT:REF /OPT:ICF /INCREMENTAL:NO /DEBUG:NONE>
    )
endif()

target_link_libraries(bridge PRIVATE
    ws2_32
    bcrypt
    crypt32
    shell32
    advapi32
    user32
    ole32
    windowsapp
)
