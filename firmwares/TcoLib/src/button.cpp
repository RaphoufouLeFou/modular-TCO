#include "../include/tco/button.hpp"

Button::Type Button::get_type() const
{
    return type_;
}
void Button::set_type(Type t)
{
    type_ = t;
}

void Button::set_id(uint8_t id)
{
    id_ = id;
}

uint8_t Button::get_id() const
{
    return id_;
}