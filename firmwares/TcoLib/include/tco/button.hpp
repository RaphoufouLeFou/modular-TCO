#ifndef _BUTTON_H_
#define _BUTTON_H_

#include <cstdint>
#include <stdint.h>

#include "config.hpp"

class Button
{
public:
    enum class Type : uint8_t
    {
        Green_Button,
        Black_Button,
    };

private:
    Type type_;
    uint8_t id_;
};

#endif // _BUTTON_H_
