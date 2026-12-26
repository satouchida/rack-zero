C=$(ls ~/.android/avd/*.avd/config.ini ~/.config/.android/avd/*.avd/config.ini 2>/dev/null | head -1)
[ "$1" = cover ] && cat >> $C <<'X'
hw.lcd.width=1768
hw.lcd.height=2208
hw.lcd.density=420
hw.keyboard.lid=yes
hw.sensor.hinge=yes
hw.sensor.hinge.count=1
hw.sensor.hinge.type=1
hw.sensor.hinge.sub_type=1
hw.sensor.hinge.ranges=0-180
hw.sensor.hinge.defaults=180
hw.sensor.hinge.areas=884-0-1-2208
hw.sensor.posture_list=1,2,3
hw.sensor.hinge_angles_posture_definitions=0-30, 30-150, 150-180
hw.displayRegion.0.1.xOffset=884
hw.displayRegion.0.1.yOffset=0
hw.displayRegion.0.1.width=884
hw.displayRegion.0.1.height=2208
X
echo "config: $C"; cat $C
