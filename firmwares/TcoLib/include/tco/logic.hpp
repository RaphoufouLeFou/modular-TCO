#ifndef _TCO_LOGIC_H_
#define _TCO_LOGIC_H_

#include <vector>

#include "power.hpp"
#include "signal.hpp"
#include "switch.hpp"
class Logic
{
public:
    static void Init(int signals = 12, int switches = 4, int detectors = 30, int powerModules = 5);
    static void Update();
    static void ButtonPress(uint8_t tile_id);

    static void UpdateSignal(Signal* s);

private:
    std::vector<Signal *> signals_;
    std::vector<Switch *> switches_;
    std::vector<Detector *> detectors_;
    std::vector<Power *> powers_;
};

#endif // _TCO_LOGIC_H_
