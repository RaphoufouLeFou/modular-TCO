#ifndef _DETECTOR_H_
#define _DETECTOR_H_

#include <cstdint>
#include <stdint.h>

#include "config.hpp"

class Detector
{
public:
    void set_id(uint8_t id);
    uint8_t get_id();
    uint8_t is_there_a_train();

private:
    uint8_t id_;
};

#endif // _DETECTOR_H_
