#pragma once

#include <stdint.h>

#define BAM_MAX_CHANNELS 16

// Pins must be on transistor bases: they are never driven HIGH,
// "on" uses the internal pull-up as base resistor.
bool bam_init(const uint8_t *pins, uint8_t count);

void bam_set(uint8_t channel, uint8_t value);
void bam_set_gamma(uint8_t channel, uint8_t brightness);

// Call from loop(): applies the new values at the next cycle
void bam_update();
