#include "addon.hpp"

AddOn::AddOn(Type t, uint8_t id)
{
    type_ = t;
    ID_ = id;
}

AddOn::Type AddOn::get_type()
{
    return type_;
}

uint8_t AddOn::get_id()
{
    return ID_;
}
void AddOn::set_id(uint8_t id)
{
    ID_ = id;
}
