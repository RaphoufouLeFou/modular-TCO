#pragma once

#include <cstdint>
#include <stdint.h>

// pID = port id
// dID = device id
// sID = singal id
// aID = swich id
// iID = detector id
// eID = power id
// tID = tile id
// uID = unique id
// cID = itemID type (swiches, signals...)

class IdManager
{
public:
    static uint8_t get_pID_from_dID(uint8_t dID);
    static uint8_t get_dID_from_uID(uint8_t uID);
    static uint8_t get_cID_from_uID(uint8_t uID);

    static void set_pID_from_dID(uint8_t pID, uint8_t dID);
    static void set_dID_from_uID(uint8_t dID, uint8_t uID);
    static void set_cID_from_uID(uint8_t cID, uint8_t uID);

private:
    static uint8_t pID_by_dID[UINT8_MAX];
    static uint8_t dID_by_uID[UINT8_MAX];
    static uint8_t cID_by_uID[UINT8_MAX];
};
