#pragma once

#include <cstddef>
#include <cstdint>

#include "packets.hpp"

#ifndef UINT8_ERROR
#    define UINT8_ERROR 255
#endif

namespace Emu
{
    DeviceType get_device(uint8_t port);

    StatusType order(uint8_t port, OrderType order, uint32_t value = 0);
    InfoType fetch(uint8_t port, FetchType fetch, uint8_t value = 0);

    StatusType set_light(uint8_t port, uint8_t signal, Light light, bool on);

    StatusType set_lights(uint8_t port, uint8_t signal, uint32_t lights);
    uint32_t get_lights(uint8_t port, uint8_t signal);

    StatusType move_switch(uint8_t port, OrderType order);
    InfoType get_switch(uint8_t port);

    StatusType set_power_level(uint8_t port, int16_t level);
    bool is_occupied(uint8_t port);
    bool get_detector(uint8_t port, uint8_t number);

    uint8_t signal_ID(uint8_t port, uint8_t signal);
    uint8_t detector_ID(uint8_t port, uint8_t number);

    uint8_t signal_port(uint8_t ID);
    uint8_t signal_number(uint8_t ID);
    uint8_t detector_port(uint8_t ID);
    uint8_t detector_number(uint8_t ID);

    void set_tile_lights(uint8_t tile_ID, uint16_t state);

    size_t get_board(uint32_t *tiles, size_t max);

    size_t get_config(char *json, size_t max);

    uint8_t get_switch_port(uint8_t tile_ID);
    uint8_t get_power_port(uint8_t tile_ID);
    uint8_t get_signal_port(uint8_t tile_ID);
    uint8_t get_signal_number(uint8_t tile_ID);

    void log(const char *format, ...) __attribute__((format(printf, 1, 2)));
}

void setup();
void loop(uint32_t now_ms);
void on_button(uint8_t tile_ID, bool pressed);
