#ifndef _LightSignal_H_
#define _LightSignal_H_

#include <stddef.h>
#include <stdint.h>

#include "config.hpp"
#include "packets.hpp"

struct Lamp
{
    uint16_t level = 0; // 8.8 fixed point, perceived brightness
    uint16_t start = 0; // level when the fade out started
    uint16_t time = 0; // ms since the fade out started
    uint16_t delay = 0; // ms of dark left before lighting
    uint8_t max = 255;
    bool want = false; // requested by the packet
    bool blink = false;
    bool on = false; // currently heating
};

class LightSignal
{
public:
    LightSignal(uint8_t id, uint8_t first_channel, uint8_t double_y,
                uint8_t red_max = 255, uint8_t green_max = 255,
                uint8_t warning_max = 255, uint8_t white_max = 20,
                uint8_t double_yellow_max = 255);

    LightSignal(const LightSignal &) = default;
    LightSignal(LightSignal &&) = default;
    LightSignal &operator=(const LightSignal &) = default;
    LightSignal &operator=(LightSignal &&) = default;

    uint8_t set_signal_lights(uint32_t data);

    void Update();

private:
    // red, green, warning, white, double yellow
    Lamp lamps_[5];
    uint8_t lamp_count_ = 4;

    uint8_t first_channel_ = 0;
    uint8_t id_ = UINT8_ERROR;
};

#endif // _LightSignal_H_
