if(ESP_PLATFORM)
    idf_component_register(INCLUDE_DIRS ".")
    return()
endif()

add_library(CommonLib INTERFACE)
target_include_directories(CommonLib INTERFACE ${CMAKE_CURRENT_LIST_DIR})
