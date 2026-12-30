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
    static void ButtonPress(uint8_t tile_id, bool pressed);

    static void UpdateSignal(Signal* s);

    static void OpenRoute(Signal *s);
    static void CancelRoute(Signal *s);
    static void PassSignal(Signal *s);

    static Signal* signal_from_id(uint8_t id);
    static Switch* switch_from_id(uint8_t id);
    static Power* power_from_zone(uint8_t zone);
    static Detector* detector_from_id(uint8_t id);
    
    static void FreeZonesBehind(Itinary *it);

    static bool is_expected_elsewhere(Signal *s, uint8_t zone);
    static bool is_crossed(Signal *s, uint8_t zone);
    static bool is_other_opened(Signal *s, uint8_t zone);
    static bool can_open(Signal *s);

private:
    static std::vector<Signal> signals_;
    static std::vector<Switch> switches_;
    static std::vector<Power> powers_;
    static std::vector<Detector> detectors_;
};

#endif // _TCO_LOGIC_H_
