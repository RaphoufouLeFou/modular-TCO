#ifndef _CONFIG_H_
#define _CONFIG_H_

#include <stdint.h>

#define TICK_PER_SECONDS (20)
#define TICK_DURATION_MS (1000 / TICK_PER_SECONDS)
#define TICK_PER_SECONDS_SIGNAL (100)
#define TICK_DURATION_SIGNAL_MS (1000 / TICK_PER_SECONDS_SIGNAL)

#define UINT8_ERROR 255

#define PACKET_BUFFER_SIZE 64

#define FLASH_PERIOD_MS 1000 // 1 Hz
#define FADE_IN_DELAY_MS 200 // dark gap before lighting
#define FADE_IN_TAU_MS 100 // rise: ~63 % after 133 ms
#define FADE_OUT_MS 500 // fully off after 650 ms
#define FADE_OUT_KNEE_MS 150 // smaller = sharper initial drop

extern uint8_t id_;

#endif // _CONFIG_H_
