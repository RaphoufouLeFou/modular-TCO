#ifndef _SWITCH_H_
#define _SWITCH_H_

#include <stdint.h>

#include "config.hpp"

class Switch
{
public:
    enum class position
    {
        PLUS,
        MINUS,
        MOVING,
        ERROR,
        UNKNOWN,
    };

    Switch(uint8_t id = UINT8_ERROR);

    Switch(const Switch &) = default;
    Switch(Switch &&) = default;
    Switch &operator=(const Switch &) = default;
    Switch &operator=(Switch &&) = default;

    void set_position(position s);
    position get_position();

    void set_id(uint8_t id);
    uint8_t get_id();

    void set_locked(bool locked);
    bool is_locked();

private:
    bool locked_;
    position position_;
    uint8_t id_;
};

#endif // _SWITCH_H_
