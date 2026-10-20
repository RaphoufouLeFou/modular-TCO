#pragma once

#include <cstdint>

#include "config.h"

class AddOn
{
public:
    enum class Type : uint8_t
    {
        None = 0,
        Signal,
        Green_Button,
        Black_Button,
    };

    AddOn(Type t, uint8_t id = UINT8_ERROR);

    Type get_type();

    uint8_t get_id();
    void set_id(uint8_t id);

protected:
    uint8_t ID_;
    Type type_;
};
