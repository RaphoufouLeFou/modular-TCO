#include "id_managers.hpp"

#include "config.h"

uint8_t IdManager::pID_by_dID[UINT8_MAX] = { UINT8_ERROR };
uint8_t IdManager::dID_by_uID[UINT8_MAX] = { UINT8_ERROR };
uint8_t IdManager::cID_by_uID[UINT8_MAX] = { UINT8_ERROR };

uint8_t IdManager::get_pID_from_dID(uint8_t dID)
{
    return pID_by_dID[dID];
}
uint8_t IdManager::get_dID_from_uID(uint8_t uID)
{
    return dID_by_uID[uID];
}
uint8_t IdManager::get_cID_from_uID(uint8_t uID)
{
    return cID_by_uID[uID];
}

void IdManager::set_pID_from_dID(uint8_t pID, uint8_t dID)
{
    pID_by_dID[dID] = pID;
}
void IdManager::set_dID_from_uID(uint8_t dID, uint8_t uID)
{
    dID_by_uID[uID] = dID;
}
void IdManager::set_cID_from_uID(uint8_t cID, uint8_t uID)
{
    cID_by_uID[uID] = cID;
}
