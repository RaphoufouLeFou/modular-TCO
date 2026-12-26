# TcoLib: ESP-IDF component, or plain CMake library (tests, emulator)

set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

if(ESP_PLATFORM)
    # on the ESP32, cJSON comes from ESP-IDF's json component
    idf_component_register(SRC_DIRS "src"
                           INCLUDE_DIRS "include"
                           PRIV_INCLUDE_DIRS "src"
                           REQUIRES CommonLib
                           PRIV_REQUIRES json)
    target_compile_options(${COMPONENT_LIB} PRIVATE -std=gnu++17)
    return()
endif()


cmake_minimum_required(VERSION 3.16)
project(TcoLib C CXX)

file(GLOB TCO_SRCS CONFIGURE_DEPENDS "${CMAKE_CURRENT_LIST_DIR}/src/*.cpp")

if(NOT TARGET CommonLib)
    add_subdirectory(../CommonLib CommonLib)
endif()

add_library(TcoLib STATIC ${TCO_SRCS} third_party/cjson/cJSON.c)
target_include_directories(TcoLib PUBLIC include PRIVATE src third_party/cjson)
target_link_libraries(TcoLib PUBLIC CommonLib)
target_compile_features(TcoLib PUBLIC cxx_std_17)
target_compile_options(TcoLib PRIVATE
    $<$<COMPILE_LANGUAGE:CXX>:-fno-exceptions -fno-rtti> -Wall -Wextra)

if(CMAKE_SOURCE_DIR STREQUAL CMAKE_CURRENT_SOURCE_DIR)
#enable_testing()
    #add_subdirectory(tests)
endif()
