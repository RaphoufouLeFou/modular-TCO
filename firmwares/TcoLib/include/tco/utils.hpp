#ifndef _TCO_UTILS_H_
#define _TCO_UTILS_H_

#include <cstdint>
#include <stdint.h>
#include <vector>

#include "config.hpp"

enum class Side : uint8_t
{
    North = 0,
    East,
    South,
    West,
    None,
};


inline uint8_t side_bit(Side s)
{
    return s == Side::None ? 0 : (1 << (uint8_t)s);
}

inline uint8_t get_uid()
{
    static uint8_t max = 0;
    return max++;    
}

#endif // _TCO_UTILS_H_
