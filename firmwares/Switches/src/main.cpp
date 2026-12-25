#include <Arduino.h>

#include "bam.hpp"
#include "config.hpp"
#include "light_signal.hpp"
#include "motor.hpp"
#include "packets.hpp"
#include "packets_handler.hpp"

uint8_t id_ = UINT8_ERROR;

const uint8_t led_pins[13] = {
    17, 15, 16, 14, 18, // signal0: channels 0-4
    5,  3,  6,  19, // signal1: channels 5-8
    10, 8,  9,  7, // signal2: channels 9-12
};

int main()
{
    init();

    Serial.begin(9600);
    Serial.setTimeout(20);

    bam_init(led_pins, 13);

    delay(200);
    // Serial.println("Hello world!");

    uint32_t last_time = millis();
    uint32_t last_time_signals = millis();

    get_motor()->init(2);

    while (1)
    {
        fetch_serial();

        uint32_t current_time = millis();
        if (current_time - last_time >= TICK_DURATION_MS)
        {
            get_motor()->Update();

            last_time += TICK_DURATION_MS;
        }

        if (current_time - last_time_signals >= TICK_DURATION_SIGNAL_MS)
        {
            get_signal0()->Update();
            get_signal1()->Update();
            get_signal2()->Update();

            bam_update();

            last_time_signals += TICK_DURATION_SIGNAL_MS;
        }
    }

    return 0;
}
