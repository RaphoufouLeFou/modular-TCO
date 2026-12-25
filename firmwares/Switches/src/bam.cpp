#include "bam.hpp"

#include <avr/pgmspace.h>

#include "Arduino.h"

// 8 us per tick, bit b lasts (2 << b) ticks, cycle = 510 ticks = 4.08 ms (~245
// Hz)
#if F_CPU == 16000000L
#    define BAM_PRESCALER ((1 << CS22) | (1 << CS20)) // /128
#elif F_CPU == 8000000L
#    define BAM_PRESCALER (1 << CS22) // /64
#else
#    error "bam: unsupported F_CPU"
#endif

// gamma 2.2
static const uint8_t gamma_table[256] PROGMEM = {
    0,   0,   0,   0,   0,   0,   0,   0,   0,   0,   0,   0,   0,   0,   0,
    1,   1,   1,   1,   1,   1,   1,   1,   1,   1,   2,   2,   2,   2,   2,
    2,   2,   3,   3,   3,   3,   3,   4,   4,   4,   4,   5,   5,   5,   5,
    6,   6,   6,   6,   7,   7,   7,   8,   8,   8,   9,   9,   9,   10,  10,
    11,  11,  11,  12,  12,  13,  13,  13,  14,  14,  15,  15,  16,  16,  17,
    17,  18,  18,  19,  19,  20,  20,  21,  22,  22,  23,  23,  24,  25,  25,
    26,  26,  27,  28,  28,  29,  30,  30,  31,  32,  33,  33,  34,  35,  35,
    36,  37,  38,  39,  39,  40,  41,  42,  43,  43,  44,  45,  46,  47,  48,
    49,  49,  50,  51,  52,  53,  54,  55,  56,  57,  58,  59,  60,  61,  62,
    63,  64,  65,  66,  67,  68,  69,  70,  71,  73,  74,  75,  76,  77,  78,
    79,  81,  82,  83,  84,  85,  87,  88,  89,  90,  91,  93,  94,  95,  97,
    98,  99,  100, 102, 103, 105, 106, 107, 109, 110, 111, 113, 114, 116, 117,
    119, 120, 121, 123, 124, 126, 127, 129, 130, 132, 133, 135, 137, 138, 140,
    141, 143, 145, 146, 148, 149, 151, 153, 154, 156, 158, 159, 161, 163, 165,
    166, 168, 170, 172, 173, 175, 177, 179, 181, 182, 184, 186, 188, 190, 192,
    194, 196, 197, 199, 201, 203, 205, 207, 209, 211, 213, 215, 217, 219, 221,
    223, 225, 227, 229, 231, 234, 236, 238, 240, 242, 244, 246, 248, 251, 253,
    255,
};

static uint8_t channel_port[BAM_MAX_CHANNELS]; // 0 = B, 1 = C, 2 = D
static uint8_t channel_mask[BAM_MAX_CHANNELS];
static uint8_t values[BAM_MAX_CHANNELS];
static uint8_t channel_count = 0;
static uint8_t dirty = 0;

static uint8_t port_all[3];
static uint8_t planes[2][8][3]; // [buffer][bit][port] = pins on
static volatile uint8_t active = 0;
static volatile uint8_t swap_pending = 0;
static uint8_t current_bit = 7;

// Never output HIGH: on = input first, then pull-up; off = pull-up off, then
// LOW
static inline __attribute__((always_inline)) void
apply_port(volatile uint8_t &ddr, volatile uint8_t &port, uint8_t all,
           uint8_t on)
{
    ddr &= ~on;
    port = (port & ~all) | on;
    ddr |= all & ~on;
}

ISR(TIMER2_COMPB_vect)
{
    uint8_t bit = current_bit;
    uint16_t ticks = 2 << bit;
    uint8_t start = OCR2B;
    uint8_t now = TCNT2;

    // Delayed by another ISR: shorten instead of missing the match (full wrap)
    if ((uint8_t)(now - start) >= ticks)
    {
        OCR2B = now + 1;
    }
    else
    {
        OCR2B = start + (uint8_t)ticks; // bit 7: +256 = same value, full wrap
    }

    if (bit == 7 && swap_pending)
    {
        active ^= 1;
        swap_pending = 0;
    }

    const uint8_t *plane = planes[active][bit];
    apply_port(DDRB, PORTB, port_all[0], plane[0]);
    apply_port(DDRC, PORTC, port_all[1], plane[1]);
    apply_port(DDRD, PORTD, port_all[2], plane[2]);

    current_bit = bit ? bit - 1 : 7;
}

bool bam_init(const uint8_t *pins, uint8_t count)
{
    if (count > BAM_MAX_CHANNELS)
    {
        return false;
    }

    for (uint8_t i = 0; i < count; i++)
    {
        // PB/PC/PD are only defined inside the core, compare registers instead
        volatile uint8_t *out = portOutputRegister(digitalPinToPort(pins[i]));
        if (out == &PORTB)
        {
            channel_port[i] = 0;
        }
        else if (out == &PORTC)
        {
            channel_port[i] = 1;
        }
        else if (out == &PORTD)
        {
            channel_port[i] = 2;
        }
        else
        {
            return false;
        }
        channel_mask[i] = digitalPinToBitMask(pins[i]);
    }

    uint8_t sreg = SREG;
    cli();

    port_all[0] = port_all[1] = port_all[2] = 0;
    for (uint8_t i = 0; i < count; i++)
    {
        port_all[channel_port[i]] |= channel_mask[i];
        values[i] = 0;
    }
    channel_count = count;
    dirty = 0;

    for (uint8_t b = 0; b < 8; b++)
    {
        for (uint8_t p = 0; p < 3; p++)
        {
            planes[0][b][p] = 0;
            planes[1][b][p] = 0;
        }
    }
    active = 0;
    swap_pending = 0;
    current_bit = 7;

    // All off: pull-up off, then drive LOW
    PORTB &= ~port_all[0];
    PORTC &= ~port_all[1];
    PORTD &= ~port_all[2];
    DDRB |= port_all[0];
    DDRC |= port_all[1];
    DDRD |= port_all[2];

    // Timer2 normal mode, compare B moved forward in the ISR
    TCCR2A = 0;
    TCCR2B = BAM_PRESCALER;
    OCR2B = TCNT2 + 2;
    TIFR2 = (1 << OCF2B);
    TIMSK2 = (1 << OCIE2B);

    SREG = sreg;
    return true;
}

void bam_set(uint8_t channel, uint8_t value)
{
    if (channel >= channel_count)
    {
        return;
    }
    values[channel] = value;
    dirty = 1;
}

void bam_set_gamma(uint8_t channel, uint8_t brightness)
{
    bam_set(channel, pgm_read_byte(&gamma_table[brightness]));
}

void bam_update()
{
    if (!dirty || swap_pending)
    {
        return;
    }

    uint8_t back = active ^ 1;
    for (uint8_t b = 0; b < 8; b++)
    {
        planes[back][b][0] = 0;
        planes[back][b][1] = 0;
        planes[back][b][2] = 0;
    }

    for (uint8_t i = 0; i < channel_count; i++)
    {
        uint8_t v = values[i];
        for (uint8_t b = 0; b < 8; b++)
        {
            if (v & (1 << b))
            {
                planes[back][b][channel_port[i]] |= channel_mask[i];
            }
        }
    }

    dirty = 0;
    swap_pending = 1; // ISR swaps at the start of the next cycle
}
