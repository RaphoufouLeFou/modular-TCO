#ifndef _DETECTOR_H_
#define _DETECTOR_H_

#include <cstdint>
#include <stdint.h>

#include "config.hpp"

class Detector
{
public:

    

    Detector(uint8_t id = UINT8_ERROR, uint8_t zone = UINT8_ERROR);

    void set_id(uint8_t id);
    uint8_t get_id() const;
    bool is_there_a_train();

    uint8_t get_zone() const;
    void set_zone(uint8_t zone);

    bool is_triggered() const;
    void set_triggered(bool triggered);


private:
    uint8_t id_;
    uint8_t zone_;
    bool triggered_;
};

#endif // _DETECTOR_H_
