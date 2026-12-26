#include "tco/tco.hpp"

namespace Tco
{

    AddOn::AddOn(Type t, uint8_t id)
    {
        type_ = t;
        ID_ = id;
    }

    AddOn::Type AddOn::get_type() const
    {
        return type_;
    }

    uint8_t AddOn::get_id() const
    {
        return ID_;
    }
    void AddOn::set_id(uint8_t id)
    {
        ID_ = id;
    }
} // namespace Tco
