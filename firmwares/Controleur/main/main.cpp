#include <stdio.h>

#include "config.h"
#include "device.hpp"
#include "files.hpp"
#include "lcd.hpp"
#include "packets.hpp"
#include "packets_serial.hpp"
#include "server.hpp"

extern "C" void app_main()
{
    printf("%s\n", "Hello world!");
    init_files();
    init_packet_serial();

    LCD_Screen lcd;
    lcd.init();

    Device::init_devices();

    Device::get_by_id(0)->order(OrderType::MOVE_MINUS, 0);
    Device::get_by_id(0)->order(OrderType::MOVE_PLUS, 0);
    Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT, 0x00000000 | (RED));

    Server server;
    server.start_server();

    for (;;)
    {
        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x00000000 | (RED));
        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x01000000 | (RED));
        vTaskDelay(pdMS_TO_TICKS(5000));

        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x01000000 | (WARN | WHITE));

        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x00000000 | (WARN | DEV60 | WHITE));
        vTaskDelay(pdMS_TO_TICKS(5000));

        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x01000000 | (GREEN | WHITE));

        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x00000000 | (DEV60 | WHITE));

        vTaskDelay(pdMS_TO_TICKS(5000));
        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x00000000 | (RED));
        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x01000000 | (RED));
        vTaskDelay(pdMS_TO_TICKS(5000));
        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x00000000 | (WARN | WHITE));
        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x01000000 | (WARN | WHITE));
        vTaskDelay(pdMS_TO_TICKS(3000));
        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x00000000 | (GREEN | WHITE));
        Device::get_by_id(0)->order(OrderType::CHANGE_LIGHT,
                                    0x01000000 | (GREEN | WHITE));
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
}
