# -*- coding: utf-8 -*-
"""머핀 타임 (Muffin Time) — v2.4.0 신규 2~8인 코믹 팝아트 카드 배틀.

공식 룰 요약
  · 2~8명 · 각자 손패 3장 · 중앙 뽑기 더미(덱 소진 시 버린 더미 자동 셔플)
  · 내 차례: ① (선택) 빨강 함정 카드 1장을 내 앞에 뒷면 설치(최대 3장, 4번째는 1장 교체)
             ② (필수) 뽑기 더미에서 1장 뽑기  OR  파랑 행동 카드 1장 사용
  · 초록 카운터로 자기 차례가 아니어도 LIFO 체인으로 끼어들기 (미니게임 카드는 카운터 불가)
  · 손패가 정확히 10장(설치한 함정 제외)일 때 '머핀 타임!' 선언 →
    다음 자기 차례가 시작될 때까지 정확히 10장을 유지하면 즉시 승리!
  · API 마스킹: 다른 플레이어의 손패 내용·뒷면 함정 정체는 절대 view JSON 에 내보내지 않는다.

카드 100종: 빨강 함정 34 · 파랑 행동 46(미니게임 5 포함) · 초록 카운터 20.
"""
import random
from game_common import (
    new_state, fx, log, is_auto, finish, base_view, norm_settings,
    bot_delay, bot_level, bot_skill, bot_mistake, first_seat,
)

NAME = "머핀 타임"
TAG = "10장 모아 머핀 타임! 코믹 카드 배틀"
DESC = "빨강 함정으로 덫을 깔고, 파랑 행동으로 뺏고 버리고, 초록 카운터로 끼어들어라! 정확히 10장을 모아 '머핀 타임!'을 외치면 승리!"
ICON = "muffin_time"
COLOR = "#E4572E"
MIN_PLAYERS = 2
MAX_PLAYERS = 8
BASE_TIMER = 40
MINS = 6
RULES = [
    "2~8명 · 각자 3장 · 내 차례엔 뽑기 또는 행동 1장",
    "빨강 함정은 앞에 뒷면 최대 3장 · 4번째는 1장 교체",
    "초록 카운터는 언제든 끼어들어 LIFO로 취소!",
    "⚡미니게임 카드는 카운터 불가 (가위바위보·반응·퀴즈)",
    "손패 정확히 10장(함정 제외)이면 머핀 타임! 버튼 발광",
    "선언 뒤 다음 내 차례까지 10장 유지하면 승리!",
    "9장·11장 불인정 · 미선언 10장은 한 바퀴 더!",
]
SETTINGS = []

WIN_TARGET = 10
START_HAND = 3
MAX_TRAPS = 3
COUNTER_SECS = 5.5      # 카운터 찬스 창(초)
MINI_SECS = 9.0         # 미니게임 선택 제한(초)
REFLEX_DELAY = (1.3, 2.6)
REFLEX_TAP_LIMIT = 5.0
REFLEX_GRACE = 0.08
MINI_CLOSE_DELAY = 2.8  # 미니게임 결과를 보여 주는 시간(초)

# ----------------------------------------------------------------------- 카드 정의
# ops: (op, arg-dict) 리스트.  target 규약: "target" 이 필요한 카드는 target: "player".
# 카드 dict: id, k(kind: trap/action/counter), n(이름), d(설명), copies, [trig], [ops], [target], [valid], [mode], [mini]

TRAP_SPECS = [
    ("t_draw_pinch", "뽑기 함정", "다른 사람이 카드를 뽑으면 그 사람에게서 1장 뺏어!", "other_draw", [("steal_target", {"n": 1})], 3),
    ("t_draw_pirate", "먹구름 함정", "다른 사람이 카드를 뽑으면 그 사람에게서 2장 뺏어!", "other_draw", [("steal_target", {"n": 2})], 2),
    ("t_draw_slip", "미끄럼 함정", "다른 사람이 카드를 뽑으면 그 사람 1장 버려!", "other_draw", [("discard_target", {"n": 1})], 2),
    ("t_draw_gift", "보상 함정", "다른 사람이 카드를 뽑으면 나도 1장 뽑아!", "other_draw", [("draw", {"n": 1})], 2),
    ("t_self_lucky", "당첨 함정", "내가 카드를 뽑으면 1장 더 뽑아!", "me_draw", [("draw", {"n": 1})], 2),
    ("t_self_bonus", "뽑고 또 뽑고", "내가 카드를 뽑으면 아무에게서 1장 뺏어!", "me_draw", [("steal_random", {"n": 1})], 2),
    ("t_stolen_parrot", "앵무새 함정", "나에게서 카드를 뺏기면 그 사람에게서 2장 뺏어!", "steal_from_me", [("steal_target", {"n": 2})], 2),
    ("t_stolen_revenge", "앙갚음 함정", "나에게서 카드를 뺏기면 그 사람 2장 버려!", "steal_from_me", [("discard_target", {"n": 2})], 2),
    ("t_stolen_pocket", "주머니 함정", "나에게서 카드를 뺏기면 1장 되뺏어!", "steal_from_me", [("steal_target", {"n": 1})], 2),
    ("t_stolen_insure", "보험 함정", "나에게서 카드를 뺏기면 나 2장 뽑아!", "steal_from_me", [("draw", {"n": 2})], 2),
    ("t_stolen_trap", "덫 사냥꾼 함정", "나에게서 카드를 뺏기면 그 사람 함정 1장 파괴!", "steal_from_me", [("destroy_trap", {"which": "target", "n": 1})], 2),
    ("t_action_pinch", "행동 저지 함정", "다른 사람이 행동 카드를 쓰면 그 사람에게서 1장 뺏어!", "other_action", [("steal_target", {"n": 1})], 2),
    ("t_action_peek", "구경꾼 함정", "다른 사람이 행동 카드를 쓰면 나 2장 뽑아!", "other_action", [("draw", {"n": 2})], 2),
    ("t_action_swap", "행동 교환 함정", "다른 사람이 행동 카드를 쓰면 그 사람과 손패를 통째로 바꿔!", "other_action", [("swap_hands", {})], 2),
    ("t_action_grab_trap", "덫 강탈 함정", "다른 사람이 행동 카드를 쓰면 그 사람 함정 1장을 빼앗아 내 앞에 설치!", "other_action", [("steal_trap", {"n": 1})], 2),
    ("t_counter_tax", "카운터 함정", "다른 사람이 카운터를 쓰면 그 사람 1장 버려!", "other_counter", [("discard_target", {"n": 1})], 2),
    ("t_counter_catch", "카운터 캐치 함정", "다른 사람이 카운터를 쓰면 그 사람에게서 1장 뺏어!", "other_counter", [("steal_target", {"n": 1})], 2),
    ("t_counter_bonus", "카운터 보너스 함정", "다른 사람이 카운터를 쓰면 나 1장 뽑아!", "other_counter", [("draw", {"n": 1})], 2),
    ("t_declare_pinch", "머핀 시비 함정", "다른 사람이 머핀 타임!을 외치면 그 사람에게서 2장 뺏어!", "other_declare", [("steal_target", {"n": 2})], 2),
    ("t_declare_snatch", "머핀 빼앗기 함정", "다른 사람이 머핀 타임!을 외치면 그 사람 1장 버려!", "other_declare", [("discard_target", {"n": 1})], 2),
    ("t_declare_boom", "선언 취소 함정", "다른 사람이 머핀 타임!을 외치면 그 사람 함정 1장 파괴하고 1장 뺏어!", "other_declare", [("destroy_trap", {"which": "target", "n": 1}), ("steal_target", {"n": 1})], 2),
    ("t_discard_pickup", "줍줍 함정", "다른 사람이 카드를 버리면 나 1장 뽑아!", "other_discard", [("draw", {"n": 1})], 2),
    ("t_discard_gap", "버린 틈 함정", "다른 사람이 카드를 버리면 그 사람에게서 1장 뺏어!", "other_discard", [("steal_target", {"n": 1})], 2),
    ("t_hand7_steal", "7장 축하 함정", "내가 7장 이상이 되면 아무에게서 1장 뺏어!", "me_hand_7", [("steal_random", {"n": 1})], 2),
    ("t_hand7_alert", "7장 경계 함정", "내가 7장 이상이 되면 다른 사람 모두 1장 버려!", "me_hand_7", [("discard_all", {"n": 1})], 2),
    ("t_hand1_draw", "멘붕 함정", "내가 1장 이하가 되면 2장 뽑아!", "me_hand_1", [("draw", {"n": 2})], 2),
    ("t_swap_steal", "손바뀜 함정", "손패가 바뀌면 아무에게서 1장 뺏어!", "hand_swap", [("steal_random", {"n": 1})], 2),
    ("t_swap_draw", "손바뀜 보너스 함정", "손패가 바뀌면 나 1장 뽑아!", "hand_swap", [("draw", {"n": 1})], 2),
    ("t_install_pinch", "함정 도둑 함정", "다른 사람이 함정을 설치하면 그 사람에게서 1장 뺏어!", "other_trap_install", [("steal_target", {"n": 1})], 2),
    ("t_install_crash", "설치 저지 함정", "다른 사람이 함정을 설치하면 그 사람 함정 1장 파괴!", "other_trap_install", [("destroy_trap", {"which": "target", "n": 1})], 2),
    ("t_target_spite", "표적 함정", "내가 행동의 대상이 되면 그 사람 1장 버려!", "targeted_me", [("discard_target", {"n": 1})], 2),
    ("t_target_snap", "반격 함정", "내가 행동의 대상이 되면 그 사람에게서 1장 뺏어!", "targeted_me", [("steal_target", {"n": 1})], 2),
    ("t_mini_watch", "관전 함정", "미니게임이 시작되면 아무에게서 1장 뺏어!", "mini_start", [("steal_random", {"n": 1})], 2),
    ("t_turn_morning", "아침 함정", "내 차례가 시작되면 1장 뽑아!", "my_turn_start", [("draw", {"n": 1})], 2),
]

ACTION_SPECS = [
    ("a_draw2", "머핀 두 개", "카드 2장을 뽑아!", None, [("draw", {"n": 2})], 3, None),
    ("a_draw3", "머핀 세 개", "카드 3장을 뽑아!", None, [("draw", {"n": 3})], 2, None),
    ("a_discard_draw3", "내일은 다르지", "내 카드 1장을 버리고 3장 뽑아!", None, [("discard_self", {"n": 1}), ("draw", {"n": 3})], 2, None),
    ("a_gap_draw", "꼴찌의 반란", "가장 많이 가진 사람과의 장수 차이만큼(최대 5장) 뽑아!", None, [("draw_gap", {"cap": 5})], 2, None),
    ("a_all_draw1", "배달 사고", "모두가 1장씩 뽑아!", None, [("draw_all", {"n": 1})], 2, None),
    ("a_rivals_draw", "열등감 폭발", "나보다 카드가 많은 사람 1명당 1장 뽑아! (최대 4장)", None, [("draw_rivals", {"n": 1, "cap": 4})], 2, None),
    ("a_lowest_draw", "동정 표", "내가 꼴찌(공동 포함)면 3장 뽑아!", None, [("draw_if_lowest", {"n": 3})], 2, None),
    ("a_steal1", "머핀 강탈", "대상에게서 1장 뺏어!", None, [("steal_target", {"n": 1})], 3, "player"),
    ("a_steal2", "머핀 대도둑", "대상에게서 2장 뺏어!", None, [("steal_target", {"n": 2})], 2, "player"),
    ("a_steal3", "머핀 싹쓸이", "대상에게서 3장 뺏어!", None, [("steal_target", {"n": 3})], 2, "player"),
    ("a_steal_all", "전 국민 강탈", "다른 사람 모두에게서 1장씩 뺏어!", None, [("steal_all", {"n": 1})], 2, None),
    ("a_steal_random", "누굴까?", "무작위 한 명에게서 2장 뺏어!", None, [("steal_random", {"n": 2})], 2, None),
    ("a_steal_leader", "부자의 텅장", "카드가 가장 많은 사람에게서 2장 뺏어!", None, [("steal_leader", {"n": 2})], 2, None),
    ("a_steal_leader1", "부자 사냥", "카드가 가장 많은 사람에게서 1장 뺏고 1장 뽑아!", None, [("steal_leader", {"n": 1}), ("draw", {"n": 1})], 2, None),
    ("a_steal_declared", "선언자 견제", "머핀 타임!을 선언한 사람에게서 2장 뺏어! (없으면 무작위)", None, [("steal_declared", {"n": 2})], 2, None),
    ("a_steal_trap", "함정 강탈", "대상의 함정 1장을 빼앗아 내 앞에 설치!", None, [("steal_trap", {"n": 1})], 2, "player"),
    ("a_peek_trap", "함정 몰래 엿보기", "대상의 함정 1장을 몰래 확인해!", None, [("peek_trap", {"which": "target", "n": 1})], 2, "player"),
    ("a_destroy_trap", "함정 폭파", "대상의 함정 1장을 파괴!", None, [("destroy_trap", {"which": "target", "n": 1})], 2, "player"),
    ("a_destroy_all_opp", "함정 소탕", "다른 사람 모두의 함정을 1장씩 파괴!", None, [("destroy_trap", {"which": "all_others", "n": 1})], 2, None),
    ("a_destroy_all", "함정 대청소", "모든 함정을 파괴! (내 것 포함)", None, [("destroy_trap", {"which": "all", "n": 9})], 2, None),
    ("a_explode", "함정 폭발", "모든 함정을 파괴하고 함정 주인은 파괴된 수만큼 버려!", None, [("explode_traps", {})], 2, None),
    ("a_collect", "내 함정 회수", "내 앞의 함정을 모두 손으로 되찾아!", None, [("collect_traps", {"which": "self"})], 2, None),
    ("a_collect_all", "함정 수거원", "모든 함정을 주인 손으로 돌려줘!", None, [("collect_traps", {"which": "all"})], 2, None),
    ("a_swap_hands", "손패 맞바꿔!", "대상과 손패를 통째로 바꿔!", None, [("swap_hands", {})], 2, "player"),
    ("a_swap_leader", "부자와 손바꿈", "카드가 가장 많은 사람과 손패를 바꿔!", None, [("swap_leader", {})], 2, None),
    ("a_swap_traps", "함정 교환", "대상과 함정을 통째로 바꿔!", None, [("swap_traps", {})], 2, "player"),
    ("a_give1", "머핀 선물", "내 카드 1장을 대상에게 떠넘겨!", None, [("give", {"n": 1})], 2, "player"),
    ("a_give2", "떠넘기기 특급", "내 카드 2장을 대상에게 떠넘겨!", None, [("give", {"n": 2})], 2, "player"),
    ("a_give_all", "전부 드립니다", "내 손패를 전부 대상에게 넘겨!", None, [("give_all", {})], 2, "player"),
    ("a_redistribute", "머핀 뒤섞기", "모든 손패를 모아 섞어 각자 장수대로 다시 나눠!", None, [("redistribute", {"mode": "counts"})], 2, None),
    ("a_fair", "공평 사회", "모든 손패를 모아 섞어 똑같이 나눠!", None, [("redistribute", {"mode": "equal"})], 2, None),
    ("a_discard1", "한 장만 내놔", "대상 카드 1장을 버려!", None, [("discard_target", {"n": 1})], 2, "player"),
    ("a_discard2", "텅 비워라", "대상 카드 2장을 버려!", None, [("discard_target", {"n": 2})], 2, "player"),
    ("a_all_discard1", "단체 버리기", "다른 사람 모두 1장씩 버려!", None, [("discard_all", {"n": 1})], 2, None),
    ("a_skip", "한 번 쉬어", "대상은 다음 차례를 건너뛰어!", None, [("skip_target", {})], 2, "player"),
    ("a_extra", "머핀 타임 연장", "한 번 더! 이번 턴 직후에 내가 다시 행동해!", None, [("extra_turn", {})], 2, None),
    ("a_reverse", "거꾸로!", "턴 방향이 반대로 돈다!", None, [("reverse", {})], 2, None),
    ("a_smuggle", "머핀 밀수", "1장 뽑고 무작위 한 명에게서 1장 뺏어!", None, [("draw", {"n": 1}), ("steal_random", {"n": 1})], 2, None),
    ("a_tax", "머핀 세금", "나보다 카드가 많은 사람에게서 1장씩 뺏어!", None, [("steal_more_than", {})], 2, None),
    ("a_per_trap", "함정 대출", "내 함정 1장당 1장 뽑아! (최대 3장)", None, [("draw_per_trap", {"max": 3})], 2, None),
    ("a_trap_rob", "함정 수집가", "내 함정 1장당 무작위 상대에게서 1장 뺏어! (최대 3장)", None, [("steal_per_trap", {"max": 3})], 2, None),
    ("m_rps_battle", "가위바위보 배틀", "전원 가위바위보! 진 사람은 전원 1장 버려! (무승부면 나 1장 뽑기) ⚡카운터 불가", "rps_battle", [], 2, None),
    ("m_rps_duel", "가위바위보 결투", "대상과 1판! 진 사람 1장 버리고 이긴 사람 2장 뽑아! (무승부면 나 1장) ⚡카운터 불가", "rps_duel", [], 2, "player"),
    ("m_reflex", "번개 반응 탭", "초록불을 먼저 탭! 1등이 꼴찌에게서 1장 뺏어! ⚡카운터 불가", "reflex", [], 2, None),
    ("m_number", "눈치 숫자 대결", "1~5 비밀 선택! 겹친 사람 1장 버리고 유일한 최고 숫자는 2장 뽑아! ⚡카운터 불가", "number_gut", [], 2, None),
    ("m_quiz", "스피드 머핀 퀴즈", "4지선다! 가장 빠르게 맞힌 사람이 2장 뽑아! ⚡카운터 불가", "muffin_quiz", [], 2, None),
]

COUNTER_SPECS = [
    # (id, name, desc, mode, valid, copies)
    ("c_not_today", "오늘은 안 돼!", "행동·함정·카운터 전부 취소! 만능 카운터", "negate", "any", 3),
    ("c_wait", "잠깐만!", "행동 카드 1장을 취소!", "negate", "action", 2),
    ("c_no_chance", "기회 없음", "행동 카드 1장을 취소!", "negate", "action", 2),
    ("c_trap_no", "이 함정 무효!", "함정 발동을 취소!", "negate", "trap", 2),
    ("c_counter_no", "카운터는 못 참지", "카운터 1장을 취소!", "negate", "counter", 2),
    ("c_mine", "내 거야!", "행동·함정·카운터를 취소하고 그 카드를 내 손으로!", "negate_steal", "any", 2),
    ("c_reflect", "반사!", "행동을 취소하고 시전자에게 되돌려 보내!", "reflect", "action", 2),
    ("c_boomerang", "부메랑!", "행동을 취소하고 시전자에게 되돌려 보내!", "reflect", "action", 2),
    ("c_iron", "철벽 머핀", "행동을 취소하고 1장 뽑아!", "negate_draw1", "action", 2),
    ("c_steel", "강철 머핀", "행동을 취소하고 2장 뽑아!", "negate_draw2", "action", 2),
    ("c_fort", "철벽 요새", "무엇이든 취소하고 1장 뽑아!", "negate_draw1", "any", 2),
    ("c_snitch", "함정 고발", "함정 발동을 취소하고 설치자를 1장 버리게 해!", "negate_trap_punish1", "trap", 2),
    ("c_report", "함정 신고", "함정 발동을 취소하고 나 1장 뽑아!", "negate_trap_draw1", "trap", 2),
    ("c_seize", "함정 접수", "함정 발동을 취소하고 그 함정을 내 손으로!", "negate_steal", "trap", 2),
    ("c_you_too", "너도 한 장!", "무엇이든 취소하고 시전자가 1장 버려!", "negate_punish1", "any", 2),
    ("c_take_two", "덤으로 두 장", "행동을 취소하고 시전자가 2장 버려!", "negate_punish2", "action", 2),
    ("c_counter_grab", "카운터 접수", "카운터를 취소하고 그 카드를 내 손으로!", "negate_steal", "counter", 2),
    ("c_counter_tax", "카운터 세금", "카운터를 취소하고 시전자가 1장 버려!", "negate_punish1", "counter", 2),
    ("c_counter_bonus", "카운터 보너스", "카운터를 취소하고 1장 뽑아!", "negate_draw1", "counter", 2),
    ("c_guard", "버티기", "무엇이든 취소!", "negate", "any", 2),
]


# v2.5.0 — 카드 표면에 보이는 '초간단 한 줄 요약' (원문 설명 d 는 자세히 보기에서 그대로 유지)
CARD_SHORT = {
    # 빨강 함정 34
    "t_draw_pinch": "남 뽑으면 1장 뺏기",
    "t_draw_pirate": "남 뽑으면 2장 뺏기",
    "t_draw_slip": "남 뽑으면 1장 버리기",
    "t_draw_gift": "남 뽑으면 나 1장 뽑기",
    "t_self_lucky": "내가 뽑으면 1장 더",
    "t_self_bonus": "내가 뽑으면 1장 뺏기",
    "t_stolen_parrot": "뺏기면 2장 되뺏기",
    "t_stolen_revenge": "뺏기면 상대 2장 버리기",
    "t_stolen_pocket": "뺏기면 1장 되뺏기",
    "t_stolen_insure": "뺏기면 나 2장 뽑기",
    "t_stolen_trap": "뺏기면 상대 함정 파괴",
    "t_action_pinch": "남 행동 시 1장 뺏기",
    "t_action_peek": "남 행동 시 나 2장 뽑기",
    "t_action_swap": "남 행동 시 손패 교환",
    "t_action_grab_trap": "남 함정 1장 빼앗기",
    "t_counter_tax": "남 카운터 시 1장 버리기",
    "t_counter_catch": "남 카운터 시 1장 뺏기",
    "t_counter_bonus": "남 카운터 시 나 1장 뽑기",
    "t_declare_pinch": "선언하면 2장 뺏기",
    "t_declare_snatch": "선언하면 1장 버리기",
    "t_declare_boom": "선언 시 함정 파괴+뺏기",
    "t_discard_pickup": "남 버리면 나 1장 뽑기",
    "t_discard_gap": "남 버리면 1장 뺏기",
    "t_hand7_steal": "7장 되면 1장 뺏기",
    "t_hand7_alert": "7장 되면 모두 1장 버리기",
    "t_hand1_draw": "1장 되면 2장 뽑기",
    "t_swap_steal": "손패 교환 시 1장 뺏기",
    "t_swap_draw": "손패 교환 시 1장 뽑기",
    "t_install_pinch": "남 함정 설치 시 1장 뺏기",
    "t_install_crash": "남 함정 설치 시 파괴",
    "t_target_spite": "표적되면 상대 1장 버리기",
    "t_target_snap": "표적되면 1장 뺏기",
    "t_mini_watch": "미니게임 시작 시 1장 뺏기",
    "t_turn_morning": "내 차례 시작 시 1장 뽑기",
    # 파랑 행동 46
    "a_draw2": "2장 뽑기",
    "a_draw3": "3장 뽑기",
    "a_discard_draw3": "1장 버리고 3장 뽑기",
    "a_gap_draw": "꼴찌 차이만큼 뽑기",
    "a_all_draw1": "모두 1장 뽑기",
    "a_rivals_draw": "나보다 많은 만큼 뽑기",
    "a_lowest_draw": "꼴찌면 3장 뽑기",
    "a_steal1": "대상에게서 1장 뺏기",
    "a_steal2": "대상에게서 2장 뺏기",
    "a_steal3": "대상에게서 3장 뺏기",
    "a_steal_all": "모두에게서 1장씩 뺏기",
    "a_steal_random": "무작위 1명 2장 뺏기",
    "a_steal_leader": "1등에게서 2장 뺏기",
    "a_steal_leader1": "1등 1장 뺏고 1장 뽑기",
    "a_steal_declared": "선언자에게서 2장 뺏기",
    "a_steal_trap": "대상 함정 1장 빼앗기",
    "a_peek_trap": "대상 함정 1장 엿보기",
    "a_destroy_trap": "대상 함정 1장 파괴",
    "a_destroy_all_opp": "모두 함정 1장씩 파괴",
    "a_destroy_all": "모든 함정 파괴",
    "a_explode": "모든 함정 파괴·버리기",
    "a_collect": "내 함정 모두 회수",
    "a_collect_all": "함정 모두 주인에게",
    "a_swap_hands": "대상과 손패 교환",
    "a_swap_leader": "1등과 손패 교환",
    "a_swap_traps": "대상과 함정 교환",
    "a_give1": "대상에게 1장 넘기기",
    "a_give2": "대상에게 2장 넘기기",
    "a_give_all": "손패 전부 넘기기",
    "a_redistribute": "손패 섞어 장수대로",
    "a_fair": "손패 섞어 똑같이",
    "a_discard1": "대상 1장 버리기",
    "a_discard2": "대상 2장 버리기",
    "a_all_discard1": "모두 1장씩 버리기",
    "a_skip": "대상 다음 차례 스킵",
    "a_extra": "한 번 더!",
    "a_reverse": "방향 반전",
    "a_smuggle": "1장 뽑고 1장 뺏기",
    "a_tax": "부자에게서 1장씩 뺏기",
    "a_per_trap": "함정 1장당 1장 뽑기",
    "a_trap_rob": "함정 1장당 1장 뺏기",
    "m_rps_battle": "전원 가위바위보! ⚡",
    "m_rps_duel": "대상과 가위바위보! ⚡",
    "m_reflex": "초록불 먼저 탭! ⚡",
    "m_number": "1~5 눈치 숫자! ⚡",
    "m_quiz": "4지선다 퀴즈! ⚡",
    # 초록 카운터 20
    "c_not_today": "전부 취소! 만능",
    "c_wait": "행동 취소",
    "c_no_chance": "행동 취소",
    "c_trap_no": "함정 발동 취소",
    "c_counter_no": "카운터 취소",
    "c_mine": "취소하고 내가 가져오기",
    "c_reflect": "행동 반사!",
    "c_boomerang": "행동 반사!",
    "c_iron": "행동 취소+1장 뽑기",
    "c_steel": "행동 취소+2장 뽑기",
    "c_fort": "전부 취소+1장 뽑기",
    "c_snitch": "함정 취소+1장 버리기",
    "c_report": "함정 취소+1장 뽑기",
    "c_seize": "함정 취소+내가 가져오기",
    "c_you_too": "취소+시전자 1장 버리기",
    "c_take_two": "행동 취소+2장 버리기",
    "c_counter_grab": "카운터 취소+내가 가져오기",
    "c_counter_tax": "카운터 취소+1장 버리기",
    "c_counter_bonus": "카운터 취소+1장 뽑기",
    "c_guard": "전부 취소",
}


def _build_cards():
    cards = {}
    order = []
    for cid, name, desc, trig, ops, copies in TRAP_SPECS:
        cards[cid] = {"id": cid, "k": "trap", "n": name, "d": desc, "s": CARD_SHORT.get(cid, desc),
                      "trig": trig, "ops": ops, "copies": copies}
        order.append(cid)
    for cid, name, desc, mini, ops, copies, target in ACTION_SPECS:
        cards[cid] = {"id": cid, "k": "action", "n": name, "d": desc, "s": CARD_SHORT.get(cid, desc),
                      "ops": ops, "copies": copies, "target": target, "mini": mini}
        order.append(cid)
    for cid, name, desc, mode, valid, copies in COUNTER_SPECS:
        cards[cid] = {"id": cid, "k": "counter", "n": name, "d": desc, "s": CARD_SHORT.get(cid, desc),
                      "mode": mode, "valid": valid, "copies": copies}
        order.append(cid)
    return cards, order


CARDS, CARD_ORDER = _build_cards()
CARD_NAMES = [c["n"] for c in CARDS.values()]
# 카드 색 구분 (클라이언트 미리보기용)
KIND_KO = {"trap": "함정", "action": "행동", "counter": "카운터"}

# ----------------------------------------------------------------------- 퀴즈 뱅크
QUIZ_BANK = [
    {"q": "초성 ‘ㅁㅍ’이 가리키는 것은?", "opts": ["머핀", "도넛", "마카롱", "와플"], "a": 0},
    {"q": "1년은 몇 개월일까요?", "opts": ["10개월", "11개월", "12개월", "13개월"], "a": 2},
    {"q": "무지개는 몇 가지 색일까요?", "opts": ["5가지", "6가지", "7가지", "8가지"], "a": 2},
    {"q": "대한민국의 수도는 어디일까요?", "opts": ["부산", "인천", "서울", "대전"], "a": 2},
    {"q": "1부터 5까지 다 더하면?", "opts": ["10", "14", "15", "16"], "a": 2},
    {"q": "하루는 몇 시간일까요?", "opts": ["12시간", "20시간", "24시간", "30시간"], "a": 2},
    {"q": "지구에서 가장 넓은 바다는?", "opts": ["대서양", "태평양", "인도양", "북극해"], "a": 1},
    {"q": "일주일은 며칠일까요?", "opts": ["5일", "6일", "7일", "8일"], "a": 2},
    {"q": "초성 ‘ㅁㅍㅌㅇㅁ’이 뜻하는 이 게임의 이름은?", "opts": ["머핀타임", "마포타임", "무한타임", "매운타임"], "a": 0},
    {"q": "블루베리의 대표 색은?", "opts": ["빨강", "노랑", "파랑", "초록"], "a": 2},
    {"q": "머핀을 오븐에 구울 때 가장 알맞은 온도는?", "opts": ["0℃", "180℃", "500℃", "1000℃"], "a": 1},
    {"q": "머핀 반죽을 부풀게 하는 재료는?", "opts": ["베이킹파우더", "소금", "식초", "후추"], "a": 0},
]
RPS_KO = {"rock": "가위", "scissors": "보", "paper": "바위"}  # placeholder, 실제 표기는 아래
CHOICE_KO = {"rock": "✊ 바위", "paper": "✋ 보", "scissors": "✌️ 가위"}
BEATS = {"rock": "scissors", "scissors": "paper", "paper": "rock"}


def valid_count(n):
    return MIN_PLAYERS <= n <= MAX_PLAYERS


# ----------------------------------------------------------------------- 기본 헬퍼
def _n(st):
    return len(st["players"])


def _card_view(inst):
    c = CARDS[inst["c"]]
    out = {"u": inst["u"], "id": c["id"], "name": c["n"], "kind": c["k"], "desc": c["d"], "short": c.get("s", c["d"]),
           "target": bool(c.get("target")), "mini": c.get("mini")}
    if c["k"] == "counter":
        out["valid"] = "action" if c.get("mode") == "reflect" else c.get("valid", "any")
    return out


def _find(hand, uid):
    for i, c in enumerate(hand):
        if c["u"] == uid:
            return i
    return -1


def _make_deck(rng):
    deck = []
    uid = 0
    for cid in CARD_ORDER:
        for _ in range(int(CARDS[cid]["copies"])):
            uid += 1
            deck.append({"u": uid, "c": cid})
    rng.shuffle(deck)
    return deck, uid


def _reshuffle(st, rng):
    if not st["discard"]:
        return False
    st["deck"] = list(st["discard"])
    st["discard"] = []
    rng.shuffle(st["deck"])
    fx(st, "reshuffle")
    log(st, "뽑기 더미가 비어 버린 더미를 섞어 다시 쌓았어요")
    return True


def _draw(st, seat, n, rng, fire=True):
    got = 0
    hand = st["players"][seat]["hand"]
    for _ in range(int(n)):
        if not st["deck"]:
            if not _reshuffle(st, rng):
                break
        hand.append(st["deck"].pop())
        got += 1
    if got:
        fx(st, "draw", seat=seat, n=got)
        if fire:
            _fire(st, "draw", {"seat": seat, "n": got})
    return got


def _to_discard(st, inst):
    st["discard"].append(inst)


def _discard_cards(st, seat, cards, rng):
    if not cards:
        return 0
    hand = st["players"][seat]["hand"]
    for c in cards:
        i = _find(hand, c["u"])
        if i >= 0:
            hand.pop(i)
            _to_discard(st, c)
    fx(st, "discard", seat=seat, n=len(cards))
    _fire(st, "discard", {"seat": seat, "n": len(cards)})
    return len(cards)


def _discard_random(st, seat, n, rng):
    hand = st["players"][seat]["hand"]
    k = min(int(n), len(hand))
    if k <= 0:
        return 0
    picks = rng.sample(list(hand), k)
    return _discard_cards(st, seat, picks, rng)


def _steal(st, thief, victim, n, rng):
    if thief is None or victim is None or thief == victim:
        return 0
    vh = st["players"][victim]["hand"]
    k = min(int(n), len(vh))
    if k <= 0:
        return 0
    picks = rng.sample(list(vh), k)
    th = st["players"][thief]["hand"]
    for c in picks:
        vh.remove(c)
        th.append(c)
    fx(st, "steal", seat=thief, **{"from": victim}, n=k)
    _fire(st, "steal", {"seat": thief, "target": victim, "n": k})
    return k


def _others(st, seat):
    return [i for i in range(_n(st)) if i != seat]


def _pick_other(st, seat, target, rng):
    """대상이 유효하면 그대로, 아니면 무작위 다른 사람."""
    if target is not None and isinstance(target, int) and 0 <= target < _n(st) and target != seat:
        return target
    os_ = _others(st, seat)
    return rng.choice(os_) if os_ else None


# ----------------------------------------------------------------------- 함정 트리거
def _trap_applies(trig, owner, ev, ctx):
    """카드의 trig(트랩 조건)가 이벤트 ev 에 반응하는지."""
    s = ctx.get("seat")
    if ev == "draw":
        return trig == "any_draw" or (trig == "me_draw" and s == owner) or (trig == "other_draw" and s != owner)
    if ev == "action":
        return trig == "any_action" or (trig == "other_action" and s != owner)
    if ev == "counter":
        return trig == "any_counter" or (trig == "other_counter" and s != owner)
    if ev == "discard":
        return trig == "any_discard" or (trig == "other_discard" and s != owner)
    if ev == "trap_install":
        return trig == "any_trap_install" or (trig == "other_trap_install" and s != owner)
    if ev == "declare":
        return trig in ("any_declare", "other_declare") and s != owner
    if ev == "steal":
        return trig == "steal_from_me" and ctx.get("target") == owner
    if ev == "hand_7":
        return trig == "me_hand_7" and s == owner
    if ev == "hand_1":
        return trig == "me_hand_1" and s == owner
    if ev == "hand_swap":
        return trig == "hand_swap"
    if ev == "mini":
        return trig == "mini_start"
    if ev == "targeted":
        return trig == "targeted_me" and ctx.get("target") == owner and s != owner
    if ev == "turn_start":
        return trig == "my_turn_start" and s == owner
    return trig == ev


def _fire(st, ev, ctx):
    """조건에 맞는 설치 함정을 모두 꺼내 대기열(triggers)에 넣는다."""
    fired = 0
    for seat, p in enumerate(st["players"]):
        keep = []
        for t in p["traps"]:
            spec = CARDS[t["c"]]
            if _trap_applies(spec.get("trig"), seat, ev, ctx):
                st["triggers"].append({"seat": seat, "card": t, "ev": dict(ctx), "evk": ev})
                fired += 1
            else:
                keep.append(t)
        p["traps"] = keep
    return fired


def _after_change(st, rng):
    # 선언은 10장 유지 중일 때만 유효
    for i, p in enumerate(st["players"]):
        if p["declared"] and len(p["hand"]) != WIN_TARGET:
            p["declared"] = False
            fx(st, "decl_broken", seat=i)
            log(st, "%s 선언 무효 — 정확히 10장이 아니게 됐어요" % p["name"])
    for i, p in enumerate(st["players"]):
        cnt = len(p["hand"])
        if cnt >= 7:
            _fire(st, "hand_7", {"seat": i})
        if cnt <= 1:
            _fire(st, "hand_1", {"seat": i})


# ----------------------------------------------------------------------- 카운터 유효성
def _counter_valid(cid, top_kind):
    c = CARDS.get(cid)
    if not c or c["k"] != "counter":
        return False
    mode = c.get("mode")
    v = c.get("valid", "any")
    if mode == "reflect":
        return top_kind == "action"
    if v == "any":
        return True
    return v == top_kind


def _has_valid_counter(st, seat, top_kind):
    for c in st["players"][seat]["hand"]:
        if _counter_valid(c["c"], top_kind):
            return True
    return False


# ----------------------------------------------------------------------- 효과 실행
def _run_ops(st, actor, target, ops, rng, now):
    """카드 효과 op들을 차례로 실행. target 은 이미 검증/보정된 seat 또는 None."""
    for op, arg in ops:
        a = arg or {}
        if op == "draw":
            _draw(st, actor, a.get("n", 1), rng)
        elif op == "draw_all":
            for s in range(_n(st)):
                _draw(st, s, a.get("n", 1), rng)
        elif op == "draw_gap":
            mx = max([len(p["hand"]) for i, p in enumerate(st["players"]) if i != actor] or [0])
            d = max(0, mx - len(st["players"][actor]["hand"]))
            if d:
                _draw(st, actor, min(a.get("cap", 5), d), rng)
        elif op == "draw_rivals":
            mine = len(st["players"][actor]["hand"])
            cnt = sum(1 for i, p in enumerate(st["players"]) if i != actor and len(p["hand"]) > mine)
            if cnt:
                _draw(st, actor, min(a.get("cap", 4), cnt * a.get("n", 1)), rng)
        elif op == "draw_if_lowest":
            mine = len(st["players"][actor]["hand"])
            mn = min([len(p["hand"]) for i, p in enumerate(st["players"]) if i != actor] or [0])
            if mine <= mn:
                _draw(st, actor, a.get("n", 3), rng)
        elif op == "discard_self":
            _discard_random(st, actor, a.get("n", 1), rng)
        elif op == "discard_target":
            v = _pick_other(st, actor, target, rng)
            if v is not None:
                _discard_random(st, v, a.get("n", 1), rng)
        elif op == "discard_all":
            for v in _others(st, actor):
                _discard_random(st, v, a.get("n", 1), rng)
        elif op == "steal_target":
            v = _pick_other(st, actor, target, rng)
            if v is not None:
                _steal(st, actor, v, a.get("n", 1), rng)
        elif op == "steal_random":
            v = _pick_other(st, actor, None, rng)
            if v is not None:
                _steal(st, actor, v, a.get("n", 1), rng)
        elif op == "steal_all":
            for v in _others(st, actor):
                _steal(st, actor, v, a.get("n", 1), rng)
        elif op == "steal_leader":
            v = _leader_other(st, actor, rng)
            if v is not None:
                _steal(st, actor, v, a.get("n", 1), rng)
        elif op == "steal_declared":
            cands = [i for i, p in enumerate(st["players"]) if i != actor and p.get("declared")]
            v = rng.choice(cands) if cands else _pick_other(st, actor, None, rng)
            if v is not None:
                _steal(st, actor, v, a.get("n", 2), rng)
        elif op == "steal_more_than":
            mine = len(st["players"][actor]["hand"])
            for v in _others(st, actor):
                if len(st["players"][v]["hand"]) > mine:
                    _steal(st, actor, v, 1, rng)
                    mine += 1
        elif op == "give":
            v = _pick_other(st, actor, target, rng)
            if v is not None:
                ah = st["players"][actor]["hand"]
                k = min(a.get("n", 1), len(ah))
                picks = rng.sample(list(ah), k)
                for c in picks:
                    ah.remove(c)
                    st["players"][v]["hand"].append(c)
                if picks:
                    fx(st, "give", seat=actor, to=v, n=len(picks))
        elif op == "give_all":
            v = _pick_other(st, actor, target, rng)
            if v is not None:
                ah = st["players"][actor]["hand"]
                n = len(ah)
                if n:
                    st["players"][v]["hand"].extend(ah)
                    st["players"][actor]["hand"] = []
                    fx(st, "give", seat=actor, to=v, n=n)
        elif op == "swap_hands":
            v = _pick_other(st, actor, target, rng)
            if v is not None:
                st["players"][actor]["hand"], st["players"][v]["hand"] = st["players"][v]["hand"], st["players"][actor]["hand"]
                fx(st, "swap", seat=actor, **{"with": v})
                _fire(st, "hand_swap", {"seat": actor, "target": v})
        elif op == "swap_leader":
            v = _leader_other(st, actor, rng)
            if v is not None:
                st["players"][actor]["hand"], st["players"][v]["hand"] = st["players"][v]["hand"], st["players"][actor]["hand"]
                fx(st, "swap", seat=actor, **{"with": v})
                _fire(st, "hand_swap", {"seat": actor, "target": v})
        elif op == "swap_traps":
            v = _pick_other(st, actor, target, rng)
            if v is not None:
                st["players"][actor]["traps"], st["players"][v]["traps"] = st["players"][v]["traps"], st["players"][actor]["traps"]
                fx(st, "swap_trap", seat=actor, **{"with": v})
        elif op == "redistribute":
            mode = a.get("mode", "counts")
            n = _n(st)
            total = sum(len(p["hand"]) for p in st["players"])
            old_counts = [len(p["hand"]) for p in st["players"]]
            pool = []
            for p in st["players"]:
                pool.extend(p["hand"])
                p["hand"] = []
            rng.shuffle(pool)
            if mode == "equal":
                base = total // n
                rem = total % n
                counts = [base + (1 if i < rem else 0) for i in range(n)]
            else:
                counts = old_counts
            for i in range(n):
                k = min(counts[i], len(pool))
                st["players"][i]["hand"] = pool[:k]
                pool = pool[k:]
            if pool:
                st["deck"].extend(pool)
            fx(st, "shuffle_hands", n=total)
            _fire(st, "hand_swap", {"seat": actor, "target": -1})
        elif op == "peek_trap":
            which = a.get("which", "target")
            victims = [v for v in _others(st, actor) if st["players"][v]["traps"]] if which == "all_others" else []
            if which == "target":
                v = _pick_other(st, actor, target, rng)
                victims = [v] if v is not None and st["players"][v]["traps"] else []
            peeks = st.setdefault("peeks", {})
            mine = peeks.setdefault(str(actor), [])
            for v in victims:
                tr = st["players"][v]["traps"]
                if not tr:
                    continue
                t = rng.choice(tr)
                ent = {"seat": v, "u": t["u"], "id": t["c"], "name": CARDS[t["c"]]["n"], "desc": CARDS[t["c"]]["d"]}
                mine[:] = [x for x in mine if x["u"] != t["u"]]
                mine.append(ent)
                fx(st, "peek", seat=actor, **{"from": v})
                log(st, "%s 님이 %s 님의 함정을 엿봤어요" % (st["players"][actor]["name"], st["players"][v]["name"]))
        elif op == "destroy_trap":
            which = a.get("which", "target")
            victims = []
            if which == "target":
                v = _pick_other(st, actor, target, rng)
                if v is not None:
                    victims = [v]
            elif which == "all_others":
                victims = _others(st, actor)
            elif which == "all":
                victims = list(range(_n(st)))
            total = 0
            for v in victims:
                tr = st["players"][v]["traps"]
                k = min(a.get("n", 1), len(tr))
                for _ in range(k):
                    t = tr.pop(rng.randrange(len(tr)))
                    _to_discard(st, t)
                    total += 1
            if total:
                fx(st, "trap_destroy", seat=actor, n=total)
        elif op == "collect_traps":
            which = a.get("which", "self")
            seats = [actor] if which == "self" else list(range(_n(st)))
            total = 0
            for v in seats:
                tr = st["players"][v]["traps"]
                if tr:
                    st["players"][v]["hand"].extend(tr)
                    total += len(tr)
                    st["players"][v]["traps"] = []
            if total:
                fx(st, "trap_collect", seat=actor, n=total)
        elif op == "explode_traps":
            total = 0
            for v, p in enumerate(st["players"]):
                k = len(p["traps"])
                if not k:
                    continue
                for t in p["traps"]:
                    _to_discard(st, t)
                p["traps"] = []
                total += k
                _discard_random(st, v, min(k, 3), rng)
            if total:
                fx(st, "explode", seat=actor, n=total)
        elif op == "steal_trap":
            v = _pick_other(st, actor, target, rng)
            if v is not None:
                tr = st["players"][v]["traps"]
                k = min(a.get("n", 1), len(tr))
                moved = 0
                for _ in range(k):
                    t = tr.pop(rng.randrange(len(tr)))
                    mine_tr = st["players"][actor]["traps"]
                    if len(mine_tr) >= MAX_TRAPS:
                        st["players"][actor]["hand"].append(t)
                    else:
                        mine_tr.append(t)
                    moved += 1
                if moved:
                    fx(st, "trap_steal", seat=actor, **{"from": v}, n=moved)
        elif op == "skip_target":
            v = _pick_other(st, actor, target, rng)
            if v is not None:
                st["players"][v]["skip"] = True
                fx(st, "skip", seat=v)
                log(st, "%s 님은 다음 차례를 건너뜁니다" % st["players"][v]["name"])
        elif op == "extra_turn":
            st["extra"] = actor
        elif op == "reverse":
            st["dir"] = -1 if st.get("dir", 1) == 1 else 1
            fx(st, "reverse", dir=st["dir"])
        elif op == "draw_per_trap":
            k = min(len(st["players"][actor]["traps"]), a.get("max", 3))
            if k:
                _draw(st, actor, k, rng)
        elif op == "steal_per_trap":
            k = min(len(st["players"][actor]["traps"]), a.get("max", 3))
            for _ in range(k):
                v = _pick_other(st, actor, None, rng)
                if v is not None:
                    _steal(st, actor, v, 1, rng)
        # 알 수 없는 op 는 조용히 무시(테스트가 전 카드 실행 검증)


def _leader_other(st, actor, rng):
    os_ = _others(st, actor)
    if not os_:
        return None
    best = max(len(st["players"][s]["hand"]) for s in os_)
    cands = [s for s in os_ if len(st["players"][s]["hand"]) == best]
    return rng.choice(cands)


# ----------------------------------------------------------------------- 턴 / 승리
def _finish_win(st, seat, now):
    n = _n(st)
    ranking = [seat] + [i for i in range(n) if i != seat]
    finish(st, seat, ranking, now)
    st["over_label"] = "🧁 %s 머핀 타임 성공!" % st["players"][seat]["name"]
    fx(st, "win", seat=seat)
    log(st, "%s 님이 머핀 타임! 선언을 지켜냈어요 — 우승!" % st["players"][seat]["name"])


def _begin_turn(st, seat, now, secs, rng):
    st["turn"] = seat
    st["turn_step"] = "main"
    st["installed"] = False
    st["bot_due"] = 0.0
    st["deadline"] = 0.0
    st["turn_count"] = int(st.get("turn_count", 0)) + 1
    p = st["players"][seat]
    cnt = len(p["hand"])
    if p["declared"]:
        if cnt == WIN_TARGET:
            _finish_win(st, seat, now)
            return
        p["declared"] = False
        fx(st, "decl_broken", seat=seat)
        log(st, "%s 선언 무효 — 10장을 유지하지 못했어요" % p["name"])
    elif cnt == WIN_TARGET:
        fx(st, "missed_declare", seat=seat)
        log(st, "%s 10장이지만 선언하지 않아 인정되지 않아요 — 이번엔 한 바퀴 더!" % p["name"])
    fx(st, "turn_start", seat=seat)
    if not is_auto(st, seat) and secs and secs > 0:
        st["deadline"] = now + secs
    _fire(st, "turn_start", {"seat": seat})


def _next_turn(st, now, secs, rng):
    n = _n(st)
    t = st.get("turn")
    if t is None:
        return
    if st.get("extra") is not None and st["extra"] == t:
        st["extra"] = None
        _begin_turn(st, t, now, secs, rng)
        return
    st["extra"] = None
    d = st.get("dir", 1)
    nxt = (t + d) % n
    for _ in range(n):
        if st["players"][nxt].get("skip"):
            st["players"][nxt]["skip"] = False
            fx(st, "skip_used", seat=nxt)
            log(st, "%s 님 차례를 건너뜁니다" % st["players"][nxt]["name"])
            nxt = (nxt + d) % n
            continue
        break
    _begin_turn(st, nxt, now, secs, rng)


def new_game(players, rng, settings=None):
    st = new_state("muffin_time", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    st["deck"], st["_uid"] = _make_deck(rng)
    st["discard"] = []
    st["stack"] = []
    st["window"] = None
    st["triggers"] = []
    st["mini"] = None
    st["pending_end"] = False
    st["extra"] = None
    st["dir"] = 1
    st["installed"] = False
    st["turn_step"] = "main"
    st["turn_count"] = 0
    st["peeks"] = {}
    for p in st["players"]:
        p["hand"] = []
        p["traps"] = []
        p["declared"] = False
        p["skip"] = False
    for i in range(_n(st)):
        for _ in range(START_HAND):
            st["players"][i]["hand"].append(st["deck"].pop())
    st["turn"] = first_seat(rng, _n(st))   # v2.6.0 — 선공 랜덤
    st["deadline"] = 0.0
    st["bot_due"] = 0.0
    return st


def start(state, now, secs, rng):
    if state.get("phase") != "playing":
        return
    _begin_turn(state, state["turn"], now, secs, rng)
    _pump(state, now, secs, rng)


# ----------------------------------------------------------------------- 스택 · 체인
def _open_window(st, now, rng):
    stack = st["stack"]
    if not stack:
        st["window"] = None
        return False
    top = stack[-1]
    kind = top["kind"]
    elig = [s for s in range(_n(st)) if s != top["seat"] and _has_valid_counter(st, s, kind)]
    if not elig:
        st["window"] = None
        return False
    ai = {}
    for s in elig:
        if is_auto(st, s):
            ai[str(s)] = now + bot_delay(st, rng, 0.45, 0.4, floor=0.3)
    st["window"] = {"deadline": round(now + COUNTER_SECS, 3), "eligible": elig, "passed": [], "ai": ai,
                    "topKind": kind, "opened": now}
    return True


def _resolve_chain(st, now, secs, rng):
    stack = st["stack"]
    if not stack:
        return
    n = len(stack)
    active = [False] * n
    active[n - 1] = True
    for i in range(n - 2, -1, -1):
        active[i] = not active[i + 1]
    stolen = set()
    reflected_by = None
    # 위에서부터 활성 카운터의 보너스 효과
    for i in range(n - 1, 0, -1):
        if not active[i]:
            continue
        it = stack[i]
        mode = CARDS[it["card"]["c"]].get("mode")
        below = stack[i - 1]
        if mode == "negate_steal":
            stolen.add(i - 1)
            st["players"][it["seat"]]["hand"].append(below["card"])
            fx(st, "counter_steal", seat=it["seat"])
        elif mode == "negate_draw1":
            _draw(st, it["seat"], 1, rng)
        elif mode == "negate_draw2":
            _draw(st, it["seat"], 2, rng)
        elif mode in ("negate_punish1", "negate_trap_punish1"):
            _discard_random(st, below["seat"], 1, rng)
        elif mode == "negate_punish2":
            _discard_random(st, below["seat"], 2, rng)
        elif mode == "negate_trap_draw1":
            _draw(st, it["seat"], 1, rng)
        elif mode == "reflect" and below["kind"] == "action":
            reflected_by = it["seat"]
    base = stack[0]
    if active[0]:
        _exec_item(st, base, None, rng)
    elif reflected_by is not None and base["kind"] == "action":
        fx(st, "reflect", seat=reflected_by)
        log(st, "%s 님이 %s의 효과를 되돌려 보냈어요!" % (
            st["players"][reflected_by]["name"], st["players"][base["seat"]]["name"]))
        _exec_item(st, base, reflected_by, rng)
    else:
        fx(st, "negated", seat=base["seat"])
    # 카드 정리
    for i, it in enumerate(stack):
        if i in stolen:
            continue
        _to_discard(st, it["card"])
    st["stack"] = []
    if base["kind"] == "action":
        st["pending_end"] = True
    _after_change(st, rng)


def _exec_item(st, item, reflect_actor, rng):
    cid = item["card"]["c"]
    spec = CARDS[cid]
    actor = item["seat"] if reflect_actor is None else reflect_actor
    if item["kind"] == "trap":
        tgt = None
        ev = item.get("ev") or {}
        es = ev.get("seat")
        if es is not None and es != actor:
            tgt = es
        fx(st, "trap_fire", seat=actor, name=spec["n"])
        log(st, "%s 님의 함정 발동 — %s!" % (st["players"][actor]["name"], spec["n"]))
    else:
        tgt = item.get("target")
        if reflect_actor is not None:
            tgt = item["seat"]  # 반사: 원래 시전자가 대상이 된다
        log(st, "%s 님 %s!" % (st["players"][actor]["name"], spec["n"]))
    _run_ops(st, actor, tgt, spec.get("ops") or [], rng, 0)
    _after_change(st, rng)


def _start_trigger(st, now, rng):
    trg = st["triggers"].pop(0)
    card = trg["card"]
    spec = CARDS[card["c"]]
    st["stack"].append({"seat": trg["seat"], "kind": "trap", "card": card, "target": None,
                        "ev": trg.get("ev") or {}})
    fx(st, "trap_reveal", seat=trg["seat"], name=spec["n"])
    _open_window(st, now, rng)


def _pump(st, now, secs, rng):
    """대기 상태가 될 때까지 동기적으로 진행한다 (스택 해소 → 트리거 발동 → 턴 넘김)."""
    changed = False
    for _ in range(300):
        if st["phase"] != "playing":
            return True
        if st.get("mini") or st.get("window"):
            return changed
        if st["stack"]:
            _resolve_chain(st, now, secs, rng)
            changed = True
            continue
        if st["triggers"]:
            _start_trigger(st, now, rng)
            changed = True
            continue
        if st.get("pending_end"):
            st["pending_end"] = False
            _next_turn(st, now, secs, rng)
            changed = True
            continue
        return changed
    return changed


def _do_counter(st, seat, uid, now, secs, rng):
    hand = st["players"][seat]["hand"]
    i = _find(hand, uid)
    if i < 0:
        return False, "손에 없는 카드예요"
    inst = hand[i]
    w = st["window"]
    if not w or seat not in w["eligible"] or seat in w["passed"]:
        return False, "지금은 카운터를 낼 수 없어요"
    top_kind = st["stack"][-1]["kind"] if st["stack"] else None
    if not _counter_valid(inst["c"], top_kind):
        return False, "이 카드로는 지금 카드를 막을 수 없어요"
    hand.pop(i)
    st["stack"].append({"seat": seat, "kind": "counter", "card": inst, "target": None})
    spec = CARDS[inst["c"]]
    fx(st, "play_card", seat=seat, cardKind="counter", name=spec["n"])
    _fire(st, "counter", {"seat": seat})
    _after_change(st, rng)
    st["window"] = None
    _open_window(st, now, rng)
    return True, None


# ----------------------------------------------------------------------- 미니게임
def _mini_participants(st, mini_kind, seat, target):
    n = _n(st)
    if mini_kind == "rps_duel":
        if target is None or target == seat:
            return [seat]
        return [seat, target]
    return list(range(n))


def _start_mini(st, mini_kind, seat, target, now, rng):
    parts = _mini_participants(st, mini_kind, seat, target)
    m = {"kind": mini_kind, "seat": seat, "participants": parts, "choice": {}, "done": False,
         "deadline": round(now + MINI_SECS, 3), "result": "", "reveal": {}, "ai": {}, "close_at": 0.0,
         "started": now}
    if mini_kind == "reflex":
        m["signal_at"] = round(now + rng.uniform(*REFLEX_DELAY), 3)
        m["deadline"] = round(m["signal_at"] + REFLEX_TAP_LIMIT, 3)
        m["signaled"] = False
    if mini_kind == "muffin_quiz":
        m["q"] = rng.randrange(len(QUIZ_BANK))
        m["ans"] = QUIZ_BANK[m["q"]]["a"]
    for s in parts:
        if is_auto(st, s):
            m["ai"][str(s)] = round(now + bot_delay(st, rng, 0.65, 0.6, floor=0.35), 3)
    if mini_kind == "reflex":
        skill = bot_skill(st)
        plan = {}
        for s in parts:
            if is_auto(st, s):
                react = max(120, int(rng.gauss(180 + (1 - skill) * 420, (1 - skill) * 150 + 40)))
                foul = rng.random() < {"easy": 0.14, "normal": 0.05, "hard": 0.01}.get(bot_level(st), 0.05)
                plan[str(s)] = {
                    "react": react, "foul": bool(foul),
                    "foul_at": round(m["signal_at"] - rng.uniform(0.2, 0.7), 3) if foul else None,
                    "tap_at": round(m["signal_at"] + react / 1000.0, 3),
                }
        m["ai_plan"] = plan
    st["mini"] = m
    st["deadline"] = 0.0
    fx(st, "mini_start", mini=mini_kind, seat=seat)
    spec = None
    for cid in CARD_ORDER:
        if CARDS[cid].get("mini") == mini_kind:
            spec = CARDS[cid]
            break
    log(st, "⚡ 미니게임 시작 — %s!" % (spec["n"] if spec else mini_kind))
    _fire(st, "mini", {"seat": seat})


def _mini_answer(st, m, seat, val):
    """선택 저장. 모두 답했으면 True."""
    m["choice"][str(seat)] = val
    return all(str(p) in m["choice"] for p in m["participants"])


def _ai_mini_answer(st, m, seat, rng):
    kind = m["kind"]
    skill = bot_skill(st)
    if kind in ("rps_battle", "rps_duel"):
        return rng.choice(["rock", "paper", "scissors"])
    if kind == "number_gut":
        return rng.randint(1, 5)
    if kind == "muffin_quiz":
        if rng.random() < 0.35 + 0.55 * skill:
            return m["ans"]
        wrong = [i for i in range(4) if i != m["ans"]]
        return rng.choice(wrong)
    if kind == "reflex":
        react = max(120, int(rng.gauss(180 + (1 - skill) * 420, (1 - skill) * 150 + 40)))
        foul = rng.random() < {"easy": 0.14, "normal": 0.05, "hard": 0.01}.get(bot_level(st), 0.05)
        return {"react": react, "foul": foul}
    return None


def _resolve_mini(st, now, rng):
    m = st["mini"]
    if not m or m.get("done"):
        return
    kind = m["kind"]
    parts = m["participants"]
    names = {s: st["players"][s]["name"] for s in parts}
    reveal = {}
    lines = []
    if kind == "rps_battle":
        ch = {int(k): v for k, v in m["choice"].items()}
        for s in parts:
            reveal[str(s)] = CHOICE_KO.get(ch.get(s, ""), "—")
        present = set(ch.values())
        if len(present) < 2:
            _draw(st, m["seat"], 1, rng)
            lines.append("무승부! 도전자 %s 1장 뽑기" % names[m["seat"]])
        else:
            losers = [s for s in parts if ch.get(s) is not None and any(BEATS[o] == ch[s] for o in present if o != ch[s])]
            for s in losers:
                _discard_random(st, s, 1, rng)
            if losers:
                lines.append("진 사람: " + ", ".join(names[s] for s in losers) + " — 각 1장 버리기")
            else:
                _draw(st, m["seat"], 1, rng)
                lines.append("무승부! 도전자 1장 뽑기")
    elif kind == "rps_duel":
        ch = {int(k): v for k, v in m["choice"].items()}
        for s in parts:
            reveal[str(s)] = CHOICE_KO.get(ch.get(s, ""), "—")
        a = m["seat"]
        b = parts[1] if len(parts) > 1 else None
        ca, cb = ch.get(a), ch.get(b) if b is not None else None
        if b is None or ca is None or cb is None or ca == cb:
            _draw(st, a, 1, rng)
            lines.append("무승부! 도전자 %s 1장 뽑기" % names[a])
        else:
            winner, loser = (a, b) if BEATS[ca] == cb else (b, a)
            _discard_random(st, loser, 1, rng)
            _draw(st, winner, 2, rng)
            lines.append("%s 승리! %s 1장 버리기 · %s 2장 뽑기" % (names[winner], names[loser], names[winner]))
    elif kind == "reflex":
        ch = {int(k): v for k, v in m["choice"].items()}
        valid = []
        slow = []
        for s in parts:
            v = ch.get(s)
            if v and not v.get("foul") and v.get("ms") is not None:
                valid.append((v["ms"], s))
                reveal[str(s)] = "%dms" % v["ms"]
            else:
                slow.append(s)
                reveal[str(s)] = "파울!" if (v and v.get("foul")) else "무응답"
        valid.sort()
        if not valid:
            lines.append("아무도 성공하지 못했어요 — 무효!")
        else:
            first = valid[0][1]
            order = [s for _, s in valid] + slow
            last = order[-1] if len(order) > 1 else None
            if first == last or last is None:
                _draw(st, first, 1, rng)
                lines.append("%s 1등! 1장 뽑기" % names[first])
            else:
                got = _steal(st, first, last, 1, rng)
                if got:
                    lines.append("%s 1등(%dms)! 꼴찌 %s에게서 1장 뺏기" % (names[first], valid[0][0], names[last]))
                else:
                    _draw(st, first, 1, rng)
                    lines.append("%s 1등(%dms)! 꼴찌 %s은 뺏을 카드가 없어 1장 뽑기" % (names[first], valid[0][0], names[last]))
    elif kind == "number_gut":
        ch = {int(k): v for k, v in m["choice"].items()}
        for s in parts:
            reveal[str(s)] = str(ch.get(s, "—"))
        counts = {}
        for s in parts:
            v = ch.get(s)
            if v is not None:
                counts[v] = counts.get(v, 0) + 1
        dup = [s for s in parts if ch.get(s) is not None and counts.get(ch[s], 0) > 1]
        for s in dup:
            _discard_random(st, s, 1, rng)
        uniq = [s for s in parts if ch.get(s) is not None and counts.get(ch[s], 0) == 1]
        best = max(uniq, key=lambda s: ch[s]) if uniq else None
        if best is not None:
            _draw(st, best, 2, rng)
        bits = []
        if dup:
            bits.append("겹친 사람: " + ", ".join(names[s] for s in dup) + " — 각 1장 버리기")
        if best is not None:
            bits.append("유일한 최고 %d → %s 2장 뽑기" % (ch[best], names[best]))
        if not bits:
            bits.append("아무 일도 없었다!")
        lines.append(" / ".join(bits))
    elif kind == "muffin_quiz":
        ch = {int(k): v for k, v in m["choice"].items()}
        q = QUIZ_BANK[m["q"]]
        for s in parts:
            v = ch.get(s)
            if not v:
                reveal[str(s)] = "무응답"
            else:
                ok = int(v.get("opt", -1)) == m["ans"]
                reveal[str(s)] = ("정답!" if ok else "오답") + " (%s)" % (q["opts"][int(v.get("opt", 0))] if 0 <= int(v.get("opt", 0)) < 4 else "?")
        correct = [(ch[s].get("t", 99.0), s) for s in parts if ch.get(s) and int(ch[s].get("opt", -1)) == m["ans"]]
        correct.sort()
        if correct:
            first = correct[0][1]
            _draw(st, first, 2, rng)
            lines.append("%s 가장 빠른 정답! 2장 뽑기" % names[first])
        else:
            lines.append("아무도 못 맞혔어요 — 정답은 '%s'" % q["opts"][m["ans"]])
    m["done"] = True
    m["reveal"] = reveal
    m["result"] = " · ".join(lines)
    m["close_at"] = round(now + MINI_CLOSE_DELAY, 3)
    fx(st, "mini_result", mini=kind, text=m["result"])
    log(st, "미니게임 결과 — " + m["result"])
    _after_change(st, rng)


def _tick_mini(st, now, secs, rng):
    m = st["mini"]
    if not m:
        return False
    changed = False
    kind = m["kind"]
    if m["done"]:
        if now >= float(m.get("close_at") or 0):
            st["mini"] = None
            st["pending_end"] = True
            _pump(st, now, secs, rng)
            return True
        return False
    parts = m["participants"]
    # AI 응답
    if kind == "reflex":
        if not m.get("signaled") and now >= m["signal_at"]:
            m["signaled"] = True
            fx(st, "mini_go", mini="reflex")
            changed = True
        plan = m.get("ai_plan") or {}
        for s in parts:
            key = str(s)
            if key in m["choice"] or key not in plan:
                continue
            pl = plan[key]
            if pl.get("foul") and pl.get("foul_at") is not None and now >= pl["foul_at"] and now < m["signal_at"]:
                m["choice"][key] = {"ms": None, "foul": True}
                fx(st, "mini_foul", seat=s)
                changed = True
                continue
            if now >= pl["tap_at"] and now >= m["signal_at"]:
                ms = max(0, int(round((now - m["signal_at"]) * 1000)))
                m["choice"][key] = {"ms": ms, "foul": False}
                fx(st, "mini_tap", seat=s, ms=ms)
                changed = True
        if now >= m["deadline"] or all(str(p) in m["choice"] for p in parts):
            _resolve_mini(st, now, rng)
            return True
        return changed
    # rps / number / quiz — AI 선택
    for s in parts:
        key = str(s)
        if key in m["choice"] or not is_auto(st, s):
            continue
        if now >= m["ai"].get(key, 0):
            val = _ai_mini_answer(st, m, s, rng)
            if kind == "muffin_quiz":
                val = {"opt": int(val), "t": round(max(0.0, now - m["started"]), 2)}
            m["choice"][key] = val
            fx(st, "mini_pick", seat=s)
            changed = True
    if now >= m["deadline"] or all(str(p) in m["choice"] for p in parts):
        _resolve_mini(st, now, rng)
        return True
    return changed


# ----------------------------------------------------------------------- 카운터 창 · 턴 tick
def _ai_window_choice(st, seat, rng):
    """봇이 카운터를 낼지 결정 → 카드 uid 또는 None(패스)."""
    w = st["window"]
    top = st["stack"][-1] if st["stack"] else None
    if not top:
        return None
    kind = top["kind"]
    skill = bot_skill(st)
    # 쓸 수 있는 카운터 후보
    cands = [c for c in st["players"][seat]["hand"] if _counter_valid(c["c"], kind)]
    if not cands:
        return None
    # 지금 막으면 얼마나 이득인지 대략 판단
    actor = top["seat"]
    opp_cnt = len(st["players"][actor]["hand"])
    my_cnt = len(st["players"][seat]["hand"])
    mode_best = None
    best_score = 0.0
    for c in cands:
        spec = CARDS[c["c"]]
        mode = spec.get("mode")
        sc = 1.0
        if kind == "trap":
            sc = 0.55            # 함정은 내게 직접 피해가 아니면 대체로 지켜봄
        if mode == "negate_steal":
            sc = 2.2
        elif mode in ("negate_draw1", "negate_draw2"):
            sc = 1.8
        elif mode in ("negate_punish1", "negate_punish2"):
            sc = 1.6
        elif mode == "reflect":
            sc = 2.4
        if top["card"]["c"] in ("a_swap_hands", "a_redistribute", "a_fair", "a_give_all") and my_cnt >= 7:
            sc += 1.2
        if top["kind"] == "counter" and (spec.get("valid") == "counter" or spec.get("valid") == "any"):
            sc = 1.5 if active_for_me(st, seat) else 0.4
        if mode == "negate" and kind == "trap":
            sc = 0.4 if spec.get("valid") == "any" else 0.7
        if sc > best_score:
            best_score = sc
            mode_best = c
    # 확률적 판단 (난이도 반영)
    p = {"easy": 0.22, "normal": 0.42, "hard": 0.68}.get(bot_level(st), 0.42) * min(1.0, best_score / 2.0)
    if kind == "trap":
        p *= 0.55
    if rng.random() < p and mode_best is not None:
        return mode_best["u"]
    return None


def active_for_me(st, seat):
    """스택 체인이 나에게 유리하게 흐르는지(간단 heuristic)."""
    # 아래에서 위로 negate 교대 — 짝수 깊이면 원래 카드가 살아남는다
    n = len(st["stack"])
    if n == 0:
        return False
    base_active = (n % 2 == 1)  # 스택 길이가 홀수면 base 가 살아남음
    my_side = (n % 2 == 1)
    return my_side


def _tick_window(st, now, secs, rng):
    w = st["window"]
    if not w:
        return False
    changed = False
    for s in list(w["eligible"]):
        if s in w["passed"]:
            continue
        if is_auto(st, s) and now >= w["ai"].get(str(s), 0):
            uid = _ai_window_choice(st, s, rng)
            if uid is not None:
                ok, _ = _do_counter(st, s, uid, now, secs, rng)
                if ok:
                    _pump(st, now, secs, rng)
                    return True
            w["passed"].append(s)
            changed = True
    if all(s in w["passed"] for s in w["eligible"]) or now >= w["deadline"]:
        st["window"] = None
        _pump(st, now, secs, rng)
        return True
    return changed


def _ai_pick_target(st, seat, rng):
    os_ = _others(st, seat)
    if not os_:
        return None
    # 선언한 사람은 대체로 피해 가고(80%), 20%만 견제한다 — 모두가 선언자를 몰아치면 아무도 못 이긴다
    declared = [s for s in os_ if st["players"][s].get("declared")]
    pool = [s for s in os_ if s not in declared]
    if declared and (not pool or rng.random() < 0.08):
        return rng.choice(declared)
    if not pool:
        pool = os_
    # 카드가 많은 상대를 조금 더 노리되, 무작위성도 크게 (가중 추첨)
    if rng.random() < 0.35:
        return rng.choice(pool)
    weights = [(s, 1.0 + max(0, len(st["players"][s]["hand"]) - 3)) for s in pool]
    tot = sum(w for _, w in weights)
    r = rng.random() * tot
    acc = 0.0
    for s, w in weights:
        acc += w
        if r <= acc:
            return s
    return weights[-1][0]


def _ai_turn_action(st, seat, now, secs, rng):
    """봇의 한 턴 행동: 함정 설치(선택) → 뽑기 또는 행동 카드 사용."""
    p = st["players"][seat]
    hand = p["hand"]
    skill = bot_skill(st)
    # 1) 함정 설치
    if not st.get("installed"):
        traps_in_hand = [c for c in hand if CARDS[c["c"]]["k"] == "trap"]
        need_hand = 4 if _n(st) <= 4 else 6
        if traps_in_hand and len(hand) >= need_hand:
            want = rng.random() < (0.45 + 0.25 * skill)
            if want:
                card = rng.choice(traps_in_hand)
                if len(p["traps"]) < MAX_TRAPS:
                    _do_install(st, seat, card["u"], None, rng)
                    _pump(st, now, secs, rng)
                    return
                elif rng.random() < 0.3:
                    _do_install(st, seat, card["u"], rng.randrange(len(p["traps"])), rng)
                    _pump(st, now, secs, rng)
                    return
    # 2) 행동 vs 뽑기
    cnt = len(hand)
    if p["declared"] and cnt == WIN_TARGET:
        # 10장 유지 중 — 장수가 줄지 않거나 유지되는 행동을 우선
        keep_actions = [c for c in hand if CARDS[c["c"]]["k"] == "action" and not CARDS[c["c"]].get("mini")
                        and any(op in ("give", "give_all", "discard_self", "steal_all", "steal_random") for op, _ in CARDS[c["c"]]["ops"])]
        if keep_actions:
            card = rng.choice(keep_actions)
            _do_play_action(st, seat, card["u"], _ai_pick_target(st, seat, rng), rng, now)
            _pump(st, now, secs, rng)
            return
        _do_draw_turn(st, seat, rng)
        _pump(st, now, secs, rng)
        return
    actions = [c for c in hand if CARDS[c["c"]]["k"] == "action"]
    best, best_score = None, 0.0
    for c in actions:
        spec = CARDS[c["c"]]
        sc = _action_score(st, seat, spec, rng)
        if sc > best_score:
            best, best_score = c, sc
    # 뽑기 기본 점수: +1장 — 그보다 확실히 이득일 때만 행동 카드를 쓴다
    # (8장 이상으로 모은 뒤에는 내 손을 줄일 수 있는 행동을 더 꺼린다)
    thr = 1.02
    if best is not None and best_score * (0.72 + 0.38 * skill) > thr:
        spec = CARDS[best["c"]]
        tgt = _ai_pick_target(st, seat, rng) if spec.get("target") == "player" else None
        _do_play_action(st, seat, best["u"], tgt, rng, now)
        _pump(st, now, secs, rng)
        return
    _do_draw_turn(st, seat, rng)
    _pump(st, now, secs, rng)


def _action_score(st, seat, spec, rng):
    """봇이 이 행동 카드를 쓸지 판단하는 점수 — '내 손패 기대 증감' + 약간의 효용.
    기준: 뽑기(+1장) = 1.0. 이보다 높아야 행동 카드를 쓴다."""
    n = _n(st)
    cnt = len(st["players"][seat]["hand"])
    ops = spec.get("ops") or []
    sc = -1.0                 # 행동 카드를 내는 순간 손에서 1장 나간다
    util = 0.0
    if spec.get("mini"):
        # 미니게임은 손패 증감이 없지만 판이 즐거워지도록 자주 도전한다 (10장 코앞이면 자제)
        return 1.22 if cnt <= 7 else 0.75
    for op, arg in ops:
        a = arg or {}
        if op == "draw":
            sc += a.get("n", 1)
        elif op == "draw_all":
            sc += a.get("n", 1)
            util += 0.04 * (n - 1)
        elif op == "draw_gap":
            mx = max([len(p["hand"]) for i, p in enumerate(st["players"]) if i != seat] or [0])
            sc += min(a.get("cap", 5), max(0, mx - cnt + 1))
        elif op == "draw_rivals":
            c = sum(1 for i, p in enumerate(st["players"]) if i != seat and len(p["hand"]) > cnt)
            sc += min(a.get("cap", 4), c)
        elif op == "draw_if_lowest":
            mn = min([len(p["hand"]) for i, p in enumerate(st["players"]) if i != seat] or [0])
            sc += a.get("n", 3) if cnt <= mn else 0.0
        elif op == "discard_self":
            sc -= a.get("n", 1)
        elif op in ("steal_target", "steal_random", "steal_leader"):
            sc += min(a.get("n", 1), max([len(p["hand"]) for i, p in enumerate(st["players"]) if i != seat] or [0]))
        elif op == "steal_all":
            sc += sum(1 for i, p in enumerate(st["players"]) if i != seat and p["hand"])
            util -= 0.25 * (n - 1)
        elif op == "steal_declared":
            dec = [i for i, p in enumerate(st["players"]) if i != seat and p.get("declared")]
            sc += 2 if dec else 0.5
        elif op == "discard_target":
            util += 0.45 * a.get("n", 1)
        elif op == "discard_all":
            util += 0.25 * (n - 1)
        elif op == "give":
            sc -= a.get("n", 1) + 0.4
        elif op == "give_all":
            sc -= cnt + 2
        elif op in ("swap_hands", "swap_leader"):
            os_ = _others(st, seat)
            if op == "swap_hands":
                mx = max([len(p["hand"]) for p in st["players"] if p is not st["players"][seat]] or [0])
            else:
                mx = max([len(st["players"][s]["hand"]) for s in os_] or [0])
            sc += max(0, mx - (cnt - 1))
        elif op == "redistribute":
            if a.get("mode") == "equal":
                avg = sum(len(p["hand"]) for p in st["players"]) / max(1, n)
                sc += (avg - (cnt - 1)) if avg > cnt else -2.0
            else:
                util -= 0.3
        elif op in ("destroy_trap", "steal_trap", "swap_traps", "explode_traps", "collect_traps", "peek_trap"):
            opp_traps = sum(len(p["traps"]) for i, p in enumerate(st["players"]) if i != seat)
            my_traps = len(st["players"][seat]["traps"])
            if op == "collect_traps":
                which = a.get("which", "self")
                sc += my_traps if which == "self" else sum(len(p["traps"]) for p in st["players"])
            elif op == "steal_trap":
                sc += 1 if opp_traps else 0
            elif op == "destroy_trap":
                util += 0.15 * min(opp_traps, 3 * a.get("n", 1) if a.get("which") != "target" else 1)
            elif op == "explode_traps":
                util += 0.1 * opp_traps - 0.4 * my_traps
                sc -= 0.1 * my_traps
            elif op == "swap_traps":
                sc += max(0, opp_traps - my_traps)
            elif op == "peek_trap":
                util += 0.08
        elif op == "skip_target":
            util += 0.55
        elif op == "extra_turn":
            util += 1.2
        elif op == "reverse":
            util += 0.02
        elif op == "draw_per_trap":
            sc += min(len(st["players"][seat]["traps"]), a.get("max", 3))
        elif op == "steal_per_trap":
            k = min(len(st["players"][seat]["traps"]), a.get("max", 3))
            sc += sum(min(k, len(st["players"][i]["hand"])) for i in _others(st, seat)) * 0.8
        elif op == "steal_more_than":
            c = sum(1 for i, p in enumerate(st["players"]) if i != seat and len(p["hand"]) > cnt)
            sc += c
    if spec.get("target") == "player":
        os_ = _others(st, seat)
        if os_ and max(len(st["players"][s]["hand"]) for s in os_) == 0:
            sc -= 0.8
    return sc + util + rng.random() * 0.15


def _do_install(st, seat, uid, replace, rng):
    p = st["players"][seat]
    hand = p["hand"]
    i = _find(hand, uid)
    if i < 0:
        return False, "손에 없는 카드예요"
    inst = hand[i]
    if CARDS[inst["c"]]["k"] != "trap":
        return False, "빨강 함정 카드만 설치할 수 있어요"
    if st.get("installed"):
        return False, "이번 차례에는 이미 함정을 설치했어요"
    if st.get("turn") != seat:
        return False, "내 차례에만 함정을 설치할 수 있어요"
    if len(p["traps"]) >= MAX_TRAPS:
        if replace is None or not isinstance(replace, int) or not (0 <= replace < len(p["traps"])):
            return False, "함정이 3장 꽉 찼어요 — 바꿔 버릴 함정을 골라 주세요"
        old = p["traps"].pop(replace)
        _to_discard(st, old)
    hand.pop(i)
    p["traps"].append(inst)
    st["installed"] = True
    fx(st, "install", seat=seat)
    log(st, "%s 님이 함정을 한 장 뒷면으로 설치했어요" % p["name"])
    _fire(st, "trap_install", {"seat": seat})
    _after_change(st, rng)
    return True, None


def _do_draw_turn(st, seat, rng):
    got = _draw(st, seat, 1, rng)
    if not got:
        log(st, "뽑을 카드가 없어요")
    _after_change(st, rng)
    st["pending_end"] = True


def _do_play_action(st, seat, uid, target, rng, now):
    p = st["players"][seat]
    hand = p["hand"]
    i = _find(hand, uid)
    if i < 0:
        return False, "손에 없는 카드예요"
    inst = hand[i]
    spec = CARDS[inst["c"]]
    if spec["k"] != "action":
        return False, "파랑 행동 카드만 사용할 수 있어요"
    if spec.get("target") == "player":
        if target is None or not isinstance(target, int) or target == seat or not (0 <= target < _n(st)):
            return False, "대상을 골라 주세요"
    else:
        target = None
    hand.pop(i)
    fx(st, "play_card", seat=seat, cardKind="action", name=spec["n"],
       target=target, mini=bool(spec.get("mini")))
    _after_change(st, rng)
    if spec.get("mini"):
        # 미니게임은 카운터 불가 — 즉시 시작, 카드 버림
        _to_discard(st, inst)
        _fire(st, "action", {"seat": seat, "target": target})
        if target is not None:
            _fire(st, "targeted", {"seat": seat, "target": target})
        _start_mini(st, spec["mini"], seat, target, now, rng)
        return True, None
    st["stack"].append({"seat": seat, "kind": "action", "card": inst, "target": target})
    _fire(st, "action", {"seat": seat, "target": target})
    if target is not None:
        _fire(st, "targeted", {"seat": seat, "target": target})
    _open_window(st, now, rng)
    return True, None


# ----------------------------------------------------------------------- action (사용자 입력)
def action(st, seat, data, now, secs, rng):
    if st.get("phase") != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or not (0 <= seat < _n(st)):
        return False, "플레이어가 아닙니다"
    if not isinstance(data, dict):
        return False, "알 수 없는 동작이에요"
    typ = data.get("type")
    p = st["players"][seat]

    # 1) 머핀 타임! 선언 — 언제든(오프턴 포함)
    if typ == "declare":
        if p["declared"]:
            return False, "이미 머핀 타임!을 선언했어요"
        if len(p["hand"]) != WIN_TARGET:
            return False, "손패가 정확히 10장일 때만 선언할 수 있어요 (지금 %d장)" % len(p["hand"])
        p["declared"] = True
        fx(st, "declare", seat=seat)
        log(st, "%s 님 '머핀 타임!' 선언! 다음 차례까지 10장을 지켜야 해요" % p["name"])
        _fire(st, "declare", {"seat": seat})
        _pump(st, now, secs, rng)
        return True, None

    # 2) 카운터 창 응답
    if typ in ("pass", "pass_counter"):
        w = st.get("window")
        if not w or seat not in w["eligible"] or seat in w["passed"]:
            return False, "지금은 카운터 찬스가 아니에요"
        w["passed"].append(seat)
        if all(s in w["passed"] for s in w["eligible"]):
            st["window"] = None
            _pump(st, now, secs, rng)
        return True, None
    if typ == "counter":
        w = st.get("window")
        if not w:
            return False, "지금은 카운터 찬스가 아니에요"
        uid = data.get("card")
        ok, msg = _do_counter(st, seat, uid, now, secs, rng)
        if not ok:
            return False, msg
        _pump(st, now, secs, rng)
        return True, None

    # 3) 미니게임 응답
    m = st.get("mini")
    if typ == "mini":
        if not m:
            return False, "지금은 미니게임이 없어요"
        if m.get("done"):
            return False, "미니게임이 이미 끝났어요"
        if seat not in m["participants"]:
            return False, "이 미니게임의 참가자가 아니에요"
        key = str(seat)
        if key in m["choice"]:
            return False, "이미 참여했어요"
        kind = m["kind"]
        if kind == "reflex":
            if data.get("tap") is not True:
                return False, "탭 동작이 필요해요"
            if now < m["signal_at"] - REFLEX_GRACE:
                m["choice"][key] = {"ms": None, "foul": True}
                fx(st, "mini_foul", seat=seat)
            else:
                ms = max(0, int(round((now - m["signal_at"]) * 1000)))
                m["choice"][key] = {"ms": ms, "foul": False}
                fx(st, "mini_tap", seat=seat, ms=ms)
        elif kind in ("rps_battle", "rps_duel"):
            ch = data.get("choice")
            if ch not in ("rock", "paper", "scissors"):
                return False, "바위·보·가위 중에 골라 주세요"
            m["choice"][key] = ch
        elif kind == "number_gut":
            try:
                v = int(data.get("choice"))
            except Exception:
                return False, "1~5 중에 골라 주세요"
            if not (1 <= v <= 5):
                return False, "1~5 중에 골라 주세요"
            m["choice"][key] = v
        elif kind == "muffin_quiz":
            try:
                opt = int(data.get("choice"))
            except Exception:
                return False, "보기 4개 중에 골라 주세요"
            if not (0 <= opt < 4):
                return False, "보기 4개 중에 골라 주세요"
            m["choice"][key] = {"opt": opt, "t": round(max(0.0, now - m["started"]), 2)}
        else:
            return False, "알 수 없는 미니게임이에요"
        if all(str(s) in m["choice"] for s in m["participants"]):
            _resolve_mini(st, now, rng)
        _pump(st, now, secs, rng)
        return True, None

    if m:
        return False, "⚡ 미니게임이 진행 중이에요 — 먼저 참여해 주세요"
    if st.get("window"):
        return False, "⚡ 카운터 찬스! 카운터를 낼지 패스할지 골라 주세요"

    # 4) 내 차례 행동
    if st.get("turn") != seat:
        return False, "당신의 차례가 아니에요"
    if typ == "install_trap":
        replace = data.get("replace")
        if replace is not None:
            try:
                replace = int(replace)
            except Exception:
                return False, "바꿀 함정을 골라 주세요"
        ok, msg = _do_install(st, seat, data.get("card"), replace, rng)
        if not ok:
            return False, msg
        _pump(st, now, secs, rng)
        return True, None
    if typ == "draw":
        _do_draw_turn(st, seat, rng)
        _pump(st, now, secs, rng)
        return True, None
    if typ == "play_action":
        target = data.get("target")
        if target is not None:
            try:
                target = int(target)
            except Exception:
                return False, "대상을 골라 주세요"
        ok, msg = _do_play_action(st, seat, data.get("card"), target, rng, now)
        if not ok:
            return False, msg
        _pump(st, now, secs, rng)
        return True, None
    return False, "알 수 없는 동작이에요"


# ----------------------------------------------------------------------- tick
def tick(st, now, secs, rng):
    if st.get("phase") != "playing":
        return False
    changed = False
    # AI 는 10장이 되면 언제든 선언한다
    for i, p in enumerate(st["players"]):
        if is_auto(st, i) and not p["declared"] and len(p["hand"]) == WIN_TARGET:
            p["declared"] = True
            fx(st, "declare", seat=i)
            log(st, "%s 님 '머핀 타임!' 선언!" % p["name"])
            _fire(st, "declare", {"seat": i})
            changed = True
    if _pump(st, now, secs, rng):
        changed = True
    if st["phase"] != "playing":
        return changed
    if st.get("mini"):
        return _tick_mini(st, now, secs, rng) or changed
    if st.get("window"):
        return _tick_window(st, now, secs, rng) or changed
    # 턴 드라이버
    t = st.get("turn")
    if t is None:
        return changed
    if is_auto(st, t):
        if not st.get("bot_due"):
            st["bot_due"] = now + bot_delay(st, rng, 0.5, 0.3, floor=0.26)
            return True
        if now >= st["bot_due"]:
            st["bot_due"] = 0.0
            _ai_turn_action(st, t, now, secs, rng)
            if _pump(st, now, secs, rng):
                changed = True
            return True
        return changed
    if st.get("deadline") and now >= st["deadline"]:
        log(st, "%s 시간 초과 — 자동으로 1장 뽑기" % st["players"][t]["name"])
        _do_draw_turn(st, t, rng)
        _pump(st, now, secs, rng)
        return True
    return changed


# ----------------------------------------------------------------------- view (좌석별 마스킹)
def _mini_view(st, seat, now):
    m = st.get("mini")
    if not m:
        return None
    kind = m["kind"]
    done = bool(m.get("done"))
    out = {
        "kind": kind, "seat": m["seat"], "participants": list(m["participants"]), "done": done,
        "deadline": m.get("deadline", 0.0), "started": m.get("started", 0.0),
        "closeAt": m.get("close_at", 0.0),
        "meIn": seat in m["participants"], "meDone": str(seat) in m["choice"],
        "result": m.get("result", "") if done else "",
    }
    key = str(seat)
    if key in m["choice"]:
        c = m["choice"][key]
        if kind == "reflex":
            out["myChoice"] = None
            out["myFoul"] = bool(c.get("foul"))
            out["myMs"] = c.get("ms")
            out["myDone"] = True
        elif kind == "muffin_quiz":
            out["myChoice"] = c.get("opt")
        else:
            out["myChoice"] = c
    else:
        out["myChoice"] = None
    if kind == "reflex":
        out["signalAt"] = None if done else m["signal_at"]
        out["signaled"] = bool(m.get("signaled"))
    if kind == "muffin_quiz":
        q = QUIZ_BANK[m["q"]]
        out["question"] = q["q"]
        out["options"] = list(q["opts"])
        if done:
            out["answer"] = m["ans"]
    if done:
        rev = []
        for s in m["participants"]:
            rev.append({"seat": s, "name": st["players"][s]["name"], "label": m["reveal"].get(str(s), "")})
        out["reveal"] = rev
        out["result"] = m.get("result", "")
    return out


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "muffin_time"
    n = _n(st)
    me = seat if (seat is not None and 0 <= seat < n) else None
    v["mySeat"] = me
    v["handLimit"] = WIN_TARGET
    v["direction"] = st.get("dir", 1)
    v["turnCount"] = st.get("turn_count", 0)
    # 내 손패 (전체 공개 — 나만)
    v["myHand"] = [_card_view(c) for c in st["players"][me]["hand"]] if me is not None else []
    v["myTraps"] = [
        {"u": t["u"], "id": CARDS[t["c"]]["id"], "name": CARDS[t["c"]]["n"],
         "desc": CARDS[t["c"]]["d"], "short": CARDS[t["c"]].get("s", CARDS[t["c"]]["d"])}
        for t in st["players"][me]["traps"]
    ] if me is not None else []
    v["deckCount"] = len(st["deck"])
    v["discardCount"] = len(st["discard"])
    top = st["discard"][-1] if st["discard"] else None
    v["discardTop"] = {"name": CARDS[top["c"]]["n"], "kind": CARDS[top["c"]]["k"]} if top else None
    # 스택 (이미 공개된 카드들만)
    v["stack"] = [
        {"seat": it["seat"], "kind": it["kind"], "kindName": KIND_KO.get(it["kind"], it["kind"]),
         "name": CARDS[it["card"]["c"]]["n"], "desc": CARDS[it["card"]["c"]]["d"],
         "short": CARDS[it["card"]["c"]].get("s", CARDS[it["card"]["c"]]["d"]),
         "target": it.get("target")}
        for it in st.get("stack", [])
    ]
    w = st.get("window")
    if w and me is not None:
        v["window"] = {
            "deadline": w["deadline"], "eligible": list(w["eligible"]), "passed": list(w["passed"]),
            "iEligible": me in w["eligible"], "iPassed": me in w["passed"],
            "topKind": w.get("topKind"),
            "waiting": [s for s in w["eligible"] if s not in w["passed"]],
        }
    else:
        v["window"] = None
    v["mini"] = _mini_view(st, me, 0)
    v["installedThisTurn"] = bool(st.get("installed")) if st.get("turn") == me else False
    v["pendingEnd"] = bool(st.get("pending_end"))
    # 내가 엿본 함정
    peeks = st.get("peeks", {}).get(str(me), []) if me is not None else []
    v["peeks"] = [{"seat": p["seat"], "u": p["u"], "name": p["name"], "desc": p["desc"]}
                  for p in peeks
                  if any(t["u"] == p["u"] for t in st["players"][p["seat"]]["traps"])]
    # 플레이어 요약 — 다른 사람의 손패 내용·함정 정체는 절대 내보내지 않는다
    players = []
    for i, p in enumerate(st["players"]):
        ent = {
            "name": p["name"], "bot": bool(p.get("bot")), "auto": is_auto(st, i),
            "isTurn": st.get("turn") == i,
            "handCount": len(p["hand"]), "declared": bool(p.get("declared")),
            "trapCount": len(p["traps"]), "skip": bool(p.get("skip")),
        }
        if i == me:
            ent["traps"] = [
                {"u": t["u"], "name": CARDS[t["c"]]["n"], "id": CARDS[t["c"]]["id"]} for t in p["traps"]
            ]
        else:
            # 뒷면 여부만 — 정체는 엿본 경우에만 peeks 로 따로 전달
            ent["traps"] = [{"u": t["u"], "hidden": True} for t in p["traps"]]
        players.append(ent)
    v["players"] = players
    v["canDeclare"] = bool(me is not None and not st["players"][me]["declared"]
                           and len(st["players"][me]["hand"]) == WIN_TARGET and st["phase"] == "playing")
    v["myDeclared"] = bool(me is not None and st["players"][me]["declared"])
    return v
