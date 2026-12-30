#ifndef _POWER_H_
#define _POWER_H_

#include <cstdint>
#include <stdint.h>

#include "config.hpp"

class Power
{
public:

    Power(uint8_t id = UINT8_ERROR);

    void set_level(int16_t level);
    int16_t get_level();

    void set_id(uint8_t id);
    uint8_t get_id();

    void unpair_next();
    void pair_next_to(Power* next);

    void unpair_prev();
    void pair_prev_to(Power* prev);


private:
    void send(int16_t level);

    int16_t level_ = 0;
    uint8_t id_;
    Power* pair_next_ = nullptr;
    Power* pair_prev_ = nullptr;
};

#endif // _POWER_H_
