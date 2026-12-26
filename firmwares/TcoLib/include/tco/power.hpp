#ifndef _POWER_H_
#define _POWER_H_

#include <cstdint>
#include <stdint.h>

#include "config.hpp"

class Power
{
public:
    void set_level(int16_t level);
    int16_t get_level();

    void set_id(uint8_t id);
    uint8_t get_id();

private:
    int16_t level_;
    uint8_t id_;
};

#endif // _POWER_H_
