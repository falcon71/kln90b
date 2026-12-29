//POWER
export const EVT_BRT_INC = "KLN90B_Brt_Inc";
export const EVT_BRT_DEC = "KLN90B_Brt_Dec";
export const EVT_POWER = "KLN90B_Power_Toggle";
export const EVT_POWER_ON = "KLN90B_Power_On"; //Intended for hardware
export const EVT_POWER_OFF = "KLN90B_Power_Off"; //Intended for hardware

//MENU
export const EVT_MSG = "KLN90B_MSG_Push";
export const EVT_DCT = "KLN90B_DCT_Push";
export const EVT_CLR = "KLN90B_CLR_Push";
export const EVT_ENT = "KLN90B_ENT_Push";
export const EVT_ALT = "KLN90B_ALT_Push";

//L KNOB

export const EVT_L_CURSOR = "KLN90B_LeftCursor_Toggle";
export const EVT_L_OUTER_LEFT = "KLN90B_LeftLargeKnob_Left";
export const EVT_L_OUTER_RIGHT = "KLN90B_LeftLargeKnob_Right";
export const EVT_L_INNER_LEFT = "KLN90B_LeftSmallKnob_Left";
export const EVT_L_INNER_RIGHT = "KLN90B_LeftSmallKnob_Right";

//R KNOB

export const EVT_R_CURSOR = "KLN90B_RightCursor_Toggle";
export const EVT_R_OUTER_LEFT = "KLN90B_RightLargeKnob_Left";
export const EVT_R_OUTER_RIGHT = "KLN90B_RightLargeKnob_Right";
export const EVT_R_INNER_LEFT = "KLN90B_RightSmallKnob_Left";
export const EVT_R_INNER_RIGHT = "KLN90B_RightSmallKnob_Right";
export const EVT_R_SCAN = "KLN90B_RightScan_Toggle";

//KEYBOARD
//#83: enter and leave keyboard mode on that side, for hardware such as a Stream Deck. The cursor comes on first if it
//is off; pressed again, keyboard mode ends and the cursor stays on. Nothing happens where no CRSR field can show: on the
//MSG page, on Super NAV 5 and on the Turn-On page (#636)
export const EVT_L_KEYBOARD = "KLN90B_LeftKeyboard_Toggle";
export const EVT_R_KEYBOARD = "KLN90B_RightKeyboard_Toggle";

//External Devices
export const EVT_APPR_ARM = "KLN90B_ApprArm_Push";

//Internal, do not use
export const EVT_R_SCAN_LEFT = "KLN90B_Internal_RightScan_Left";
export const EVT_R_SCAN_RIGHT = "KLN90B_Internal_RightScan_Right";
export const EVT_KEY = "KLN90B_Internal_Key:";