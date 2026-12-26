idf_component_register(SRCS 
        "id_managers.cpp"
        "server.cpp"
        "main.cpp"
        "lcd.cpp"
        "files.cpp"
        "packets_serial.cpp"
        "device.cpp"
        "signal.cpp"
        "id_managers.cpp"

        
                    INCLUDE_DIRS "." REQUIRES TcoLib CommonLib nvs_flash json esp_http_server esp_wifi spiffs
                    )
                    
spiffs_create_partition_image(storage data_folder FLASH_IN_PROJECT)
                    
target_compile_options(${COMPONENT_LIB} PRIVATE -std=gnu++17)
