
cmake_minimum_required(VERSION 3.20)
project(TcoTests CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Debug)
endif()

file(GLOB TCO_SRCS CONFIGURE_DEPENDS "${CMAKE_CURRENT_LIST_DIR}/../src/*.cpp")
list(FILTER TCO_SRCS EXCLUDE REGEX "addon\\.cpp$")

include(CheckCXXSourceCompiles)
set(SANITIZE -fsanitize=address,undefined)
set(CMAKE_REQUIRED_FLAGS -fsanitize=address,undefined)
check_cxx_source_compiles("int main() { return 0; }" HAS_SANITIZER)
unset(CMAKE_REQUIRED_FLAGS)

enable_testing()

function(add_tco_test name)
    add_executable(${name} ${name}.cpp fakes.cpp ${ARGN})
    target_include_directories(${name} PRIVATE ../include)
    target_compile_options(${name} PRIVATE -Wall -Wextra)
    if(HAS_SANITIZER)
        target_compile_options(${name} PRIVATE ${SANITIZE})
        target_link_options(${name} PRIVATE ${SANITIZE})
    endif()
endfunction()

set(NO_LEAKS ASAN_OPTIONS=detect_leaks=0)

function(add_tests file)
    add_tco_test(test_${file} ${TCO_SRCS})
    foreach(t ${ARGN})
        add_test(NAME ${file}.${t} COMMAND test_${file} ${t})
        set_tests_properties(${file}.${t} PROPERTIES ENVIRONMENT ${NO_LEAKS})
    endforeach()
endfunction()

add_tests(tile round_trip fields empty keeps_config)

add_tests(parts first_values ids pair pair_prev unpair pair_again pair_other
          pair_chain pair_null level_limits detector switch_moves signal_open
          board_zones board_wrong_zone board_tiles)

add_tests(itinary signal_side next_signal next_signal_crossing route
          route_zones waiting_train occupied_route reserve own_route_is_free
          one_zone no_zone board_edge)

add_tests(logic green_button turned_button black_button
          black_button_with_train second_press stays_open open_in_advance
          refused closed_signals open_with_train train_ahead signal_colors
          route_power power_direction no_power_module no_stop_detector
          other_way_detector lookup unknown_tile)

add_tests(train no_press next_signal_stops long_train green_way
          power_off_behind comes_back cancelled two_trains long_run)

add_tests(routes waiting_train_in_other_zone zone_used_twice cancel_at_any_time
          other_way_while_moving wrong_track far_train_is_not_moved
          switch_moves_after_green)

add_test(NAME leaks.tile COMMAND test_tile round_trip)
add_test(NAME leaks.route COMMAND test_itinary route)
add_test(NAME leaks.button COMMAND test_logic second_press)
set_tests_properties(leaks.tile leaks.route leaks.button PROPERTIES
    ENVIRONMENT
    "ASAN_OPTIONS=malloc_context_size=4;LSAN_OPTIONS=max_leaks=1")
