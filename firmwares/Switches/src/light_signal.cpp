#include "light_signal.hpp"

#include <stdint.h>

#include "Arduino.h"
#include "bam.hpp"
#include "config.hpp"
#include "packets.hpp"

static void fade(Lamp &lamp, uint8_t channel)
{
    uint16_t level = lamp.level;

    if (lamp.on)
    {
        // Filament heating: fast rise, slows near max
        uint16_t max_level = lamp.max << 8;
        uint16_t left = max_level - level;
        uint16_t step =
            (uint32_t)left * TICK_DURATION_SIGNAL_MS / FADE_IN_TAU_MS;
        level = (step && step < left) ? level + step : max_level;
    }
    else
    {
        if (level == 0)
        {
            return;
        }

        lamp.time += TICK_DURATION_SIGNAL_MS;
        if (lamp.time >= FADE_OUT_MS)
        {
            level = 0;
        }
        else
        {
            // 1/x shifted to reach 0 at FADE_OUT_MS: fast drop, no long tail
            uint32_t a =
                (uint32_t)lamp.start * (FADE_OUT_MS - lamp.time) / FADE_OUT_MS;
            level = a * FADE_OUT_KNEE_MS / (FADE_OUT_KNEE_MS + lamp.time);
        }
    }

    if ((level >> 8) != (lamp.level >> 8))
    {
        bam_set_gamma(channel, level >> 8);
    }
    lamp.level = level;
}

LightSignal::LightSignal(uint8_t id, uint8_t first_channel, uint8_t double_y,
                         uint8_t red_max, uint8_t green_max,
                         uint8_t warning_max, uint8_t white_max,
                         uint8_t double_yellow_max)
{
    id_ = id;
    first_channel_ = first_channel;
    lamp_count_ = double_y > 0 ? 5 : 4;

    lamps_[0].max = red_max;
    lamps_[1].max = green_max;
    lamps_[2].max = warning_max;
    lamps_[3].max = white_max;
    lamps_[4].max = double_yellow_max;
}

uint8_t LightSignal::set_signal_lights(uint32_t data)
{
    uint8_t id = (data >> 24) & 0xFF;

    if (id != id_)
    {
        return 1;
    }

    // Same order as lamps_: red, green, warning, white, double yellow
    static const uint32_t masks[5] = { RED, GREEN, WARN, WHITE, DEV30 | DEV60 };

    for (uint8_t i = 0; i < lamp_count_; i++)
    {
        Lamp &lamp = lamps_[i];
        bool want = data & masks[i];

        // Delay only from dark, a lamp still glowing heats up again at once
        if (want && !lamp.want)
        {
            lamp.delay = lamp.level ? 0 : FADE_IN_DELAY_MS;
        }
        else if (!want)
        {
            lamp.delay = 0;
        }
        lamp.want = want;
    }

    // DEV60 flashes, DEV30 is fixed
    lamps_[4].blink = data & DEV60;

    return 0;
}

void LightSignal::Update()
{
    // Shared by all signals so they flash together
    bool flash_on = (millis() % FLASH_PERIOD_MS) < FLASH_PERIOD_MS / 2;

    for (uint8_t i = 0; i < lamp_count_; i++)
    {
        Lamp &lamp = lamps_[i];

        if (lamp.delay > 0)
        {
            lamp.delay = lamp.delay > TICK_DURATION_SIGNAL_MS
                ? lamp.delay - TICK_DURATION_SIGNAL_MS
                : 0;
        }

        bool on = lamp.want && lamp.delay == 0 && (!lamp.blink || flash_on);
        if (!on && lamp.on)
        {
            lamp.start = lamp.level;
            lamp.time = 0;
        }
        lamp.on = on;

        fade(lamp, first_channel_ + i);
    }
}
