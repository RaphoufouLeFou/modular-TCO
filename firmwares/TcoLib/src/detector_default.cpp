#include "../include/tco/detector.hpp"
#include "../include/tco/utils.hpp"

__attribute__((weak)) Detector::Detector(uint8_t id, uint8_t zone) 
    : id_(id == UINT8_ERROR ? get_uid() : id)
    , zone_(zone)
    , triggered_(false)
{}

__attribute__((weak)) void Detector::set_triggered(bool triggered)
{
    triggered_ = triggered;
}

__attribute__((weak)) bool Detector::is_triggered() const
{
    return triggered_;
}

__attribute__((weak)) void Detector::set_id(uint8_t id)
{
    id_ = id;
}
__attribute__((weak)) uint8_t Detector::get_id() const
{
    return id_;
}

__attribute__((weak)) void Detector::set_zone(uint8_t zone)
{
    zone_ = zone;
}
__attribute__((weak)) uint8_t Detector::get_zone() const
{
    return zone_;
}

__attribute__((weak)) bool Detector::is_there_a_train()
{
    return triggered_;
}