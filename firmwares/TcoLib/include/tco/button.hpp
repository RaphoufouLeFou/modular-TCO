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
        None = 0,
        Green_Button,
        Black_Button,
    };

    Type get_type() const;
    void set_type(Type t);

    void set_id(uint8_t id);
    uint8_t get_id() const;


private:
    Type type_ = Type::None;
    uint8_t id_ = UINT8_ERROR;
};

#endif // _BUTTON_H_
