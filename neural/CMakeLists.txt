cmake_minimum_required(VERSION 3.20)
project(xen_infer LANGUAGES CXX)
add_executable(xen-infer infer.cpp rife/warp.cpp)
target_compile_features(xen-infer PRIVATE cxx_std_17)
target_include_directories(xen-infer PRIVATE rife "${CMAKE_BINARY_DIR}")
if(APPLE)
  target_include_directories(xen-infer PRIVATE "${SDK}/ncnn.framework/Versions/A/Headers/ncnn")
  foreach(lib ncnn glslang openmp)
    target_link_libraries(xen-infer PRIVATE "${SDK}/${lib}.framework/Versions/A/${lib}")
  endforeach()
  # ncnn's Apple SDK references vkGetInstanceProcAddr directly. Resolve it
  # from our signed MoltenVK dylib in the app, binaries/ or target/debug/.
  target_link_libraries(xen-infer PRIVATE "-framework Foundation"
    "${CMAKE_CURRENT_SOURCE_DIR}/../src-tauri/resources/libMoltenVK.dylib")
  set_target_properties(xen-infer PROPERTIES BUILD_WITH_INSTALL_RPATH TRUE
    INSTALL_RPATH "@loader_path/../Resources/resources;@loader_path/../resources;@loader_path/../../resources")
else()
  find_package(ncnn CONFIG REQUIRED)
  target_link_libraries(xen-infer PRIVATE ncnn)
endif()
if(MSVC)
  target_compile_definitions(xen-infer PRIVATE NOMINMAX)
endif()
