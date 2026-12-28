"""OX 퀴즈 — 한국어 상식·과학·게임·넌센스 OX 문제를 모두가 동시에 맞히는 퀴즈 대결 (2~4인, AI 지원)."""
import random
from game_common import (
    new_state, fx, log, finish, base_view, norm_settings, bot_skill,
)

NAME = "OX 퀴즈"
TAG = "O/X 순발력 상식 대결"
DESC = "재미있는 상식·과학·게임·넌센스 문제를 O와 X로! 빠를수록 점수가 높아진다"
ICON = "ox_quiz"
COLOR = "#0891B2"
MIN_PLAYERS = 2
MAX_PLAYERS = 4
BASE_TIMER = 12
MINS = 3
RULES = [
    "OX 문제에 동시에 답해요 (한 문제 한 번)",
    "빠를수록 점수가 높아요 · 정답 10점+보너스",
    "오답은 0점, 연속 정답이 끊겨요",
    "총점이 가장 높은 사람이 우승!",
]
SETTINGS = [
    {"id": "questions", "label": "문제 수", "type": "choice", "options": [{"v": 5, "label": "5문제 (빠름)"}, {"v": 10, "label": "10문제 (기본)"}, {"v": 15, "label": "15문제"}], "default": 10},
    {"id": "qtime", "label": "문제당 시간", "type": "choice", "options": [{"v": 8, "label": "8초 (스피드)"}, {"v": 12, "label": "12초 (기본)"}, {"v": 18, "label": "18초 (여유)"}], "default": 12},
    {"id": "streak", "label": "연속 정답 보너스", "type": "toggle", "default": True},
]

# 문제 은행 — 모두 정답이 명확한 사실/상식으로 선별 (q, a=정답(O=True/X=False), cat, tip)
BANK = [
    # 과학·자연
    {"q": "펭귄은 하늘을 날 수 있는 새이다.", "a": False, "cat": "과학", "tip": "펭귄은 날개가 있지만 물속에서 헤엄치는 데 쓰는 날지 못하는 새예요."},
    {"q": "지구에서 가장 큰 바다는 태평양이다.", "a": True, "cat": "과학", "tip": "태평양은 지구 표면의 약 3분의 1을 덮는 가장 큰 바다예요."},
    {"q": "태양은 지구보다 크다.", "a": True, "cat": "과학", "tip": "태양의 지름은 지구의 약 109배예요."},
    {"q": "달에는 바람이 불어 모래언덕이 생긴다.", "a": False, "cat": "과학", "tip": "달은 대기가 거의 없어서 바람이 불지 않아요."},
    {"q": "1기압에서 물은 100℃에서 끓는다.", "a": True, "cat": "과학", "tip": "1기압 기준 물의 끓는점은 100℃예요."},
    {"q": "번개가 치면 소리가 먼저 들리고 빛이 나중에 보인다.", "a": False, "cat": "과학", "tip": "빛이 소리보다 훨씬 빨라서 번쩍임이 먼저 보이고 천둥이 뒤에 들려요."},
    {"q": "상어는 단단한 뼈를 가진 물고기이다.", "a": False, "cat": "과학", "tip": "상어는 뼈 대신 연골로 이루어진 연골 어류예요."},
    {"q": "박쥐는 눈이 없어 초음파로만 앞을 본다.", "a": False, "cat": "과학", "tip": "박쥐에게도 눈이 있어요. 다만 어둠 속에서는 초음파(반향 위치 측정)를 주로 써요."},
    {"q": "타조는 날지 못하지만 빠르게 달릴 수 있다.", "a": True, "cat": "과학", "tip": "타조는 시속 60~70km까지 달리는 가장 빠른 새 중 하나예요."},
    {"q": "사람의 뼈는 어른이 된 뒤에도 계속 새로 만들어진다.", "a": True, "cat": "과학", "tip": "뼈는 평생 오래된 부분을 흡수하고 새 뼈를 만드는 과정을 반복해요."},
    {"q": "지구가 스스로 도는 자전 덕분에 낮과 밤이 생긴다.", "a": True, "cat": "과학", "tip": "지구의 자전으로 태양을 향하는 쪽은 낮, 반대쪽은 밤이 돼요."},
    {"q": "소리는 진공 속에서도 잘 전달된다.", "a": False, "cat": "과학", "tip": "소리는 매질이 있어야 전달돼요. 우주 진공에서는 소리가 들리지 않아요."},
    {"q": "북극곰의 털은 하나하나가 하얀색이다.", "a": False, "cat": "과학", "tip": "북극곰 털은 투명하고 속이 비어 있어 빛을 흩어 하얗게 보여요. 피부는 검은색이에요."},
    {"q": "다이아몬드와 석탄은 모두 탄소로 이루어져 있다.", "a": True, "cat": "과학", "tip": "배열 방식만 다를 뿐 둘 다 탄소 원자로 이루어진 물질이에요."},
    {"q": "사람의 심장은 하루에 약 10만 번 뛴다.", "a": True, "cat": "과학", "tip": "분당 60~80번 뛰는 심장은 하루에 약 10만 번 뛰어요."},
    {"q": "지구에서 가장 높은 산은 에베레스트산이다.", "a": True, "cat": "과학", "tip": "에베레스트산은 해발 약 8,849m로 지구에서 가장 높아요."},
    {"q": "번개가 친 뒤 3초 만에 천둥이 들리면 약 1km 떨어져서 쳤다는 뜻이다.", "a": True, "cat": "과학", "tip": "소리는 1초에 약 340m를 가므로 3초면 약 1km예요."},
    {"q": "빛은 소리보다 빠르다.", "a": True, "cat": "과학", "tip": "빛은 1초에 약 30만 km, 소리는 공기 중에서 약 340m를 가요."},
    {"q": "코끼리는 점프를 할 수 없다.", "a": True, "cat": "과학", "tip": "코끼리는 몸무게가 너무 무거워 네 발이 모두 땅을 떠나는 점프를 못 해요."},
    {"q": "기린의 목뼈는 사람보다 훨씬 많다.", "a": False, "cat": "과학", "tip": "기린도 포유류이므로 사람과 같은 7개의 목뼈를 가졌어요. 뼈 하나하나가 길 뿐이에요."},
    {"q": "얼음은 물보다 가벼워서 물 위에 뜬다.", "a": True, "cat": "과학", "tip": "얼음의 밀도가 물보다 작아서 물 위에 떠요."},
    {"q": "달은 스스로 빛을 낸다.", "a": False, "cat": "과학", "tip": "달은 스스로 빛을 내지 않고 태양 빛을 반사해 빛나 보여요."},
    {"q": "거미는 곤충이다.", "a": False, "cat": "과학", "tip": "거미는 다리가 8개인 거미류예요. 곤충은 다리가 6개예요."},
    {"q": "나무도 밤에는 산소를 마시고 이산화탄소를 내뿜는다.", "a": True, "cat": "과학", "tip": "식물도 밤에는 광합성을 멈추고 호흡만 하므로 산소를 소비해요."},
    {"q": "사람의 DNA는 침팬지의 DNA와 약 99% 비슷하다.", "a": True, "cat": "과학", "tip": "사람과 침팬지의 유전 정보는 약 98~99%가 비슷한 것으로 알려져 있어요."},
    {"q": "번개는 한 번 떨어진 곳에 두 번 다시 떨어지지 않는다.", "a": False, "cat": "과학", "tip": "높은 건물처럼 조건이 맞으면 같은 곳에 여러 번 떨어질 수 있어요."},
    {"q": "지구의 달은 하나뿐이다.", "a": True, "cat": "과학", "tip": "지구를 도는 자연 위성은 달 하나예요."},
    {"q": "화성은 태양계에서 가장 뜨거운 행성이다.", "a": False, "cat": "과학", "tip": "가장 뜨거운 행성은 금성이에요. 화성은 차가운 편이에요."},
    {"q": "태양계에서 가장 큰 행성은 목성이다.", "a": True, "cat": "과학", "tip": "목성은 지구의 약 1,300배 부피를 가진 가장 큰 행성이에요."},
    {"q": "소금을 물에 녹이면 물의 끓는점이 높아진다.", "a": True, "cat": "과학", "tip": "소금물은 순수한 물보다 더 높은 온도에서 끓어요."},
    {"q": "육상 동물 중 가장 빠른 동물은 치타이다.", "a": True, "cat": "과학", "tip": "치타는 시속 100km 이상으로 달릴 수 있어요."},
    {"q": "고래는 물고기이다.", "a": False, "cat": "과학", "tip": "고래는 폐로 숨을 쉬고 새끼에게 젖을 먹이는 포유류예요."},
    {"q": "돌고래는 포유류이다.", "a": True, "cat": "과학", "tip": "돌고래는 폐로 숨을 쉬고 젖을 먹이는 포유류이에요."},
    {"q": "박쥐는 포유류이다.", "a": True, "cat": "과학", "tip": "박쥐는 날 수 있지만 깃털 대신 털이 있고 젖을 먹이는 포유류예요."},
    {"q": "펭귄은 남극에만 산다.", "a": False, "cat": "과학", "tip": "펭귄은 남극 외에 남아메리카, 아프리카 남부, 오스트레일리아 등에도 살아요."},
    {"q": "세상에서 가장 큰 동물은 흰긴수염고래이다.", "a": True, "cat": "과학", "tip": "흰긴수염고래(대왕고래)는 지구에서 가장 큰 동물이에요."},
    {"q": "달걀 껍데기 색은 닭의 품종에 따라 다르다.", "a": True, "cat": "과학", "tip": "품종과 유전에 따라 흰색, 갈색, 푸른색 달걀을 낳는 닭이 있어요."},
    # 한국·문화·상식
    {"q": "훈민정음(한글)은 세종대왕 때 만들어졌다.", "a": True, "cat": "한국", "tip": "세종대왕이 1443년 훈민정음을 창제하고 1446년에 반포했어요."},
    {"q": "대한민국의 수도는 서울특별시이다.", "a": True, "cat": "한국", "tip": "대한민국의 수도는 서울특별시예요."},
    {"q": "무궁화는 대한민국의 국화이다.", "a": True, "cat": "한국", "tip": "무궁화는 대한민국의 국화로 '영원히 피고 지지 않는 꽃'이라는 뜻을 담고 있어요."},
    {"q": "대한민국의 화폐 단위는 엔화이다.", "a": False, "cat": "한국", "tip": "대한민국의 화폐 단위는 원(₩)이에요. 엔화는 일본의 화폐예요."},
    {"q": "조선 시대의 수도는 한양이었다.", "a": True, "cat": "한국", "tip": "조선은 1394년 한양으로 도읍을 옮겨 500여 년간 수도를 삼았어요."},
    {"q": "광화문은 경복궁의 정문이다.", "a": True, "cat": "한국", "tip": "광화문은 경복궁의 남쪽 정문이에요."},
    {"q": "백두산은 한국과 중국의 국경에 있다.", "a": True, "cat": "한국", "tip": "백두산은 대한민국과 중국의 국경 지대에 있는 산이에요."},
    {"q": "대한민국은 반도 국가이다.", "a": True, "cat": "한국", "tip": "한반도는 바다로 둘러싸인 반도예요."},
    {"q": "제주도는 화산 활동으로 만들어졌다.", "a": True, "cat": "한국", "tip": "제주도는 한라산을 만든 화산 활동으로 생겨난 화산섬이에요."},
    {"q": "설날에는 떡볶이를 먹는 풍습이 있다.", "a": False, "cat": "한국", "tip": "설날에는 떡국을 먹어요. 떡볶이는 분식이에요."},
    {"q": "복날에는 보양식으로 삼계탕을 먹곤 한다.", "a": True, "cat": "한국", "tip": "여름 복날에 더위를 이기려고 삼계탕 같은 보양식을 먹어요."},
    {"q": "부산은 대한민국에서 두 번째로 큰 도시이다.", "a": True, "cat": "한국", "tip": "부산은 서울 다음으로 인구가 많은 대한민국 제2의 도시예요."},
    {"q": "독도는 울릉도보다 동쪽에 있다.", "a": True, "cat": "한국", "tip": "독도는 울릉도에서 동남쪽으로 약 87km 떨어져 있어요."},
    {"q": "한글날은 10월 3일이다.", "a": False, "cat": "한국", "tip": "한글날은 10월 9일이에요. 10월 3일은 개천절이에요."},
    {"q": "한글날은 10월 9일이다.", "a": True, "cat": "한국", "tip": "한글날은 훈민정음 반포를 기념하는 10월 9일이에요."},
    {"q": "가야금은 줄을 뜯어 소리를 내는 한국 전통 현악기이다.", "a": True, "cat": "한국", "tip": "가야금은 열두 줄을 손가락으로 뜯어 연주하는 현악기예요."},
    {"q": "판소리는 소리꾼 한 명과 고수 한 명이 함께 하는 한국 전통 공연이다.", "a": True, "cat": "한국", "tip": "판소리는 소리꾼이 노래와 말로 이야기를 하고 고수가 북으로 장단을 맞춰요."},
    {"q": "태권도는 한국의 전통 무술이다.", "a": True, "cat": "한국", "tip": "태권도는 발차기와 주먹을 쓰는 한국의 전통 무술이에요."},
    {"q": "한국의 전통 가옥 한옥에는 온돌이 없다.", "a": False, "cat": "한국", "tip": "한옥에는 방바닥을 따뜻하게 데우는 온돌이 있어요."},
    {"q": "김치는 한국의 전통 발효 음식이다.", "a": True, "cat": "한국", "tip": "김치는 배추 등을 소금에 절여 양념과 함께 발효시킨 음식이에요."},
    # 게임·스포츠·인터넷
    {"q": "체스에서 첫 수로 가장 많이 움직이는 기물은 폰이다.", "a": True, "cat": "게임", "tip": "체스에서 백은 보통 첫 수로 폰을 움직여요."},
    {"q": "체스판은 8×8, 모두 64칸이다.", "a": True, "cat": "게임", "tip": "체스판은 가로 8칸, 세로 8칸으로 총 64칸이에요."},
    {"q": "바둑에서 흑이 백보다 먼저 둔다.", "a": True, "cat": "게임", "tip": "바둑은 흑이 먼저 두고, 백이 뒤를 이어요. 흑은 6집 반을 덤으로 내요."},
    {"q": "19줄 바둑판에는 361개의 점이 있다.", "a": True, "cat": "게임", "tip": "19×19=361개의 교차점이 있어요."},
    {"q": "테트리스의 막대기 블록(I)은 4칸짜리이다.", "a": True, "cat": "게임", "tip": "테트리스 모든 블록은 4개의 칸으로 이루어져 있어요."},
    {"q": "마인크래프트의 세계는 큐브 블록으로 이루어져 있다.", "a": True, "cat": "게임", "tip": "마인크래프트는 블록을 쌓아 세계를 만드는 샌드박스 게임이에요."},
    {"q": "포켓몬 '피카츄'의 타입은 불꽃이다.", "a": False, "cat": "게임", "tip": "피카츄는 전기 타입 포켓몬이에요."},
    {"q": "슈퍼마리오에서 마리오는 루이지의 형이다.", "a": True, "cat": "게임", "tip": "마리오가 형, 루이지가 동생이에요."},
    {"q": "리그 오브 레전드는 5대5로 겨루는 게임이다.", "a": True, "cat": "게임", "tip": "리그 오브 레전드의 기본 경기는 5대5 팀 대전이에요."},
    {"q": "마인크래프트의 크리퍼는 가까이 오면 폭발한다.", "a": True, "cat": "게임", "tip": "크리퍼는 플레이어를 발견하면 다가와 폭발해요."},
    {"q": "닌텐도 스위치는 휴대용으로도 사용할 수 있다.", "a": True, "cat": "게임", "tip": "닌텐도 스위치는 거치형과 휴대용을 오갈 수 있는 콘솔이에요."},
    {"q": "축구는 한 팀에 11명이 뛴다.", "a": True, "cat": "스포츠", "tip": "축구는 골키퍼를 포함해 한 팀 11명이 경기에 나서요."},
    {"q": "야구 경기의 정규 이닝은 9이닝이다.", "a": True, "cat": "스포츠", "tip": "야구는 1~9회까지 정규 이닝을 치르고, 동점이면 연장전을 해요."},
    {"q": "농구 골대의 높이는 약 3m이다.", "a": True, "cat": "스포츠", "tip": "농구 골대의 림 높이는 3.05m예요."},
    {"q": "탁구공은 야구공보다 크다.", "a": False, "cat": "스포츠", "tip": "탁구공은 지름 40mm로 야구공(약 74mm)보다 작아요."},
    {"q": "배구는 한 팀 6명이 코트에서 경기한다.", "a": True, "cat": "스포츠", "tip": "배구는 한 팀 6명이 코트에 서요."},
    {"q": "올림픽은 4년마다 열린다.", "a": True, "cat": "스포츠", "tip": "하계 올림픽은 4년마다 열려요."},
    {"q": "FIFA 월드컵은 4년마다 열린다.", "a": True, "cat": "스포츠", "tip": "월드컵은 4년마다 열리는 최대 축구 대회예요."},
    {"q": "100m 달리기는 마라톤보다 길다.", "a": False, "cat": "스포츠", "tip": "마라톤은 약 42.195km로 100m보다 훨씬 길어요."},
    {"q": "스마트폰의 와이파이와 블루투스는 모두 무선 통신 기술이다.", "a": True, "cat": "인터넷", "tip": "와이파이와 블루투스 모두 전파를 이용한 무선 통신이에요."},
    {"q": "컴퓨터의 CPU는 데이터를 저장하는 기억 장치이다.", "a": False, "cat": "인터넷", "tip": "CPU는 중앙처리장치로 계산과 명령을 처리해요. 저장은 메모리·SSD가 해요."},
    {"q": "유튜브는 처음부터 동영상 공유 사이트로 시작했다.", "a": True, "cat": "인터넷", "tip": "유튜브는 2005년 동영상 공유 사이트로 문을 열었어요."},
    {"q": "인터넷에서 'ㅋㅋㅋ'는 웃음을 나타내는 표현이다.", "a": True, "cat": "인터넷", "tip": "'ㅋㅋㅋ'는 키득거리는 웃음소리를 나타내요."},
    {"q": "이모지 '👍'은 보통 '좋아요'나 '엄지척'을 뜻한다.", "a": True, "cat": "인터넷", "tip": "엄지손가락을 든 모양은 승낙·칭찬의 뜻이에요."},
    # 음식·생활·수학·넌센스
    {"q": "피자는 이탈리아에서 유래한 음식으로 알려져 있다.", "a": True, "cat": "상식", "tip": "피자는 이탈리아 나폴리 지방에서 유래한 음식으로 알려져 있어요."},
    {"q": "초콜릿의 원료는 카카오 열매이다.", "a": True, "cat": "상식", "tip": "카카오 열매의 씨를 발효·건조해 초콜릿을 만들어요."},
    {"q": "커피는 식물의 씨앗(원두)으로 만든다.", "a": True, "cat": "상식", "tip": "커피나무 열매 속의 씨앗을 볶아 원두를 만들어요."},
    {"q": "사과 씨를 심으면 사과나무가 자란다.", "a": True, "cat": "상식", "tip": "사과 씨에서 싹이 나 자라면 사과나무가 돼요."},
    {"q": "귤 껍질을 손으로 까면 손에 향이 남는다.", "a": True, "cat": "상식", "tip": "귤 껍질의 향 성분이 손에 묻어요."},
    {"q": "0은 짝수이다.", "a": True, "cat": "넌센스", "tip": "0은 2로 나누어떨어지므로 수학에서 짝수로 분류해요."},
    {"q": "삼각형의 세 내각의 합은 180도이다.", "a": True, "cat": "넌센스", "tip": "평면 위 삼각형의 내각의 합은 항상 180도예요."},
    {"q": "원의 지름은 반지름의 2배이다.", "a": True, "cat": "넌센스", "tip": "지름은 원의 중심을 지나 양 끝을 이은 선으로 반지름의 2배예요."},
    {"q": "12개를 한 다스라고 한다.", "a": True, "cat": "넌센스", "tip": "다스는 12개를 세는 단위예요."},
    {"q": "한 시간은 3600초이다.", "a": True, "cat": "넌센스", "tip": "60분 × 60초 = 3600초예요."},
    {"q": "일주일은 168시간이다.", "a": True, "cat": "넌센스", "tip": "7일 × 24시간 = 168시간이에요."},
    {"q": "평년(윤년이 아닌 해)은 365일이다.", "a": True, "cat": "넌센스", "tip": "평년은 365일, 윤년은 366일이에요."},
    {"q": "사람의 이는 평생 한 번만 난다.", "a": False, "cat": "상식", "tip": "유치가 빠지고 영구치가 새로 난 뒤 평생 사용해요."},
    {"q": "1 + 1 = 2이다.", "a": True, "cat": "넌센스", "tip": "기본 중의 기본! 1+1은 2예요."},
    {"q": "정사각형의 네 각은 모두 90도이다.", "a": True, "cat": "넌센스", "tip": "정사각형은 네 변이 같고 네 각이 모두 직각인 사각형이에요."},
    {"q": "겨울에 입는 '패딩'은 오리털로 만든 것만 있다.", "a": False, "cat": "넌센스", "tip": "패딩에는 오리털뿐 아니라 거위털, 화학 솜(폴리에스터)으로 채운 것도 있어요."},
]


def valid_count(n):
    return 2 <= n <= 4


def _cfg(st):
    return st.get("settings") or {}


def new_game(players, rng, settings=None):
    st = new_state("ox_quiz", players)
    st["settings"] = norm_settings(SETTINGS, settings)
    n = len(players)
    st["scores"] = [0] * n
    st["streaks"] = [0] * n
    st["best_streak"] = [0] * n
    total = int(_cfg(st).get("questions", 10))
    total = max(1, min(total, len(BANK)))
    order = rng.sample(range(len(BANK)), total)
    st["order"] = order
    st["total"] = total
    st["q_idx"] = -1
    st["answers"] = [None] * n
    st["closed"] = False
    st["deadline"] = 0.0
    st["inter_end"] = 0.0
    st["qtime"] = int(_cfg(st).get("qtime", 12))
    st["turn"] = None
    st["winners"] = []
    st["last_reveal"] = None
    st["bot_plan"] = {}
    _start_question(st, 0.0, rng)
    return st


def _q(st):
    return BANK[st["order"][st["q_idx"]]]


def _start_question(st, now, rng):
    st["q_idx"] += 1
    st["closed"] = False
    st["answers"] = [None] * len(st["players"])
    st["qtime"] = int(_cfg(st).get("qtime", 12))
    st["deadline"] = now + st["qtime"]
    st["inter_end"] = 0.0
    st["last_reveal"] = None
    st["round"] = st["q_idx"] + 1
    q = _q(st)
    # AI 계획: 난이도별 정답 확률·응답 속도
    plan = {}
    lv = st.get("bot_level", "normal")
    skill = bot_skill(st)
    p_ok = {"easy": 0.56, "normal": 0.76, "hard": 0.93}.get(lv, 0.76)
    lo, hi = {"easy": (2.4, 6.2), "normal": (1.4, 4.6), "hard": (0.8, 2.8)}.get(lv, (1.4, 4.6))
    for i, p in enumerate(st["players"]):
        if not p.get("bot"):
            continue
        ok = rng.random() < p_ok
        val = q["a"] if ok else (not q["a"])
        delay = rng.uniform(lo, hi)
        plan[str(i)] = {"at": round(now + delay, 2), "value": val, "done": False}
    st["bot_plan"] = plan
    fx(st, "question", idx=st["q_idx"] + 1, total=st["total"])


def start(state, now, secs, rng):
    if state.get("phase") != "playing":
        return
    if state.get("closed"):
        return
    # new_game 은 시각 0 기준 → 실제 now 기준으로 이동
    delta = now
    state["deadline"] = now + int(state.get("qtime", 12))
    plan = state.get("bot_plan") or {}
    for key in plan:
        plan[key]["at"] = round(plan[key]["at"] + delta, 2)
    state["bot_plan"] = plan


def _apply_answer(st, seat, value, now, rng):
    if st["closed"] or st["answers"][seat] is not None:
        return False
    q = _q(st)
    correct = (bool(value) == bool(q["a"]))
    qtime = max(1, int(st.get("qtime", 12)))
    remain = max(0.0, st["deadline"] - now)
    pts = 0
    if correct:
        bonus = int(round(5.0 * remain / qtime))
        streak_bonus = 0
        st["streaks"][seat] += 1
        st["best_streak"][seat] = max(st["best_streak"][seat], st["streaks"][seat])
        if _cfg(st).get("streak", True) and st["streaks"][seat] >= 2:
            streak_bonus = min(st["streaks"][seat] - 1, 3)
        pts = 10 + bonus + streak_bonus
        st["scores"][seat] += pts
    else:
        st["streaks"][seat] = 0
    st["answers"][seat] = {
        "value": bool(value),
        "correct": correct,
        "pts": pts,
        "remain": round(remain, 2),
    }
    fx(st, "answer", seat=seat, value=bool(value), correct=correct, pts=pts)
    log(st, f"{st['players'][seat]['name']} {'O' if value else 'X'} 제출" + (f" — 정답! +{pts}점" if correct else " — 오답"))
    if all(a is not None for a in st["answers"]):
        _close_question(st, now)
    return True


def _close_question(st, now):
    if st["closed"]:
        return
    q = _q(st)
    st["closed"] = True
    st["deadline"] = 0.0
    st["inter_end"] = now + 2.6
    # 답하지 않은 사람은 연속 정답 초기화
    for i, a in enumerate(st["answers"]):
        if a is None:
            st["streaks"][i] = 0
    per = []
    for i, a in enumerate(st["answers"]):
        per.append({
            "seat": i, "answered": a is not None,
            "value": a["value"] if a else None,
            "correct": bool(a and a["correct"]),
            "pts": a["pts"] if a else 0,
        })
    st["last_reveal"] = {"answer": bool(q["a"]), "tip": q["tip"], "cat": q["cat"], "per": per}
    fx(st, "q_reveal", answer=bool(q["a"]))
    log(st, f"정답: {'O' if q['a'] else 'X'} — {q['tip']}")


def _finish_match(st, now):
    n = len(st["players"])
    best = max(st["scores"])
    winners = [i for i in range(n) if st["scores"][i] == best]
    ranking = sorted(range(n), key=lambda i: (-st["scores"][i], -st["best_streak"][i]))
    st["winners"] = winners
    finish(st, winners[0], ranking, now)
    if len(winners) > 1:
        st["over_label"] = "공동 우승! " + ", ".join(st["players"][i]["name"] for i in winners)
    fx(st, "win", seat=winners[0])
    log(st, f"최종 우승: {', '.join(st['players'][i]['name'] for i in winners)} ({best}점)")


def action(st, seat, data, now, secs, rng):
    if st["phase"] != "playing":
        return False, "게임이 끝났습니다"
    if seat is None or seat >= len(st["players"]):
        return False, "플레이어가 아닙니다"
    if st["closed"]:
        return False, "이 문제는 끝났습니다 — 다음 문제를 기다리는 중"
    if st["answers"][seat] is not None:
        return False, "이미 답했습니다"
    if data.get("type", "answer") != "answer":
        return False, "알 수 없는 동작"
    if "value" not in data:
        return False, "O 또는 X를 선택하세요"
    val = data.get("value")
    if isinstance(val, str):
        val = val.strip().upper() in ("O", "TRUE", "1", "YES")
    else:
        val = bool(val)
    if now > st["deadline"] + 0.25:
        return False, "시간이 끝났습니다"
    _apply_answer(st, seat, val, now, rng)
    return True, None


def tick(st, now, secs, rng):
    if st["phase"] != "playing":
        return False
    changed = False
    if st["closed"]:
        if now >= st.get("inter_end", 0) + 0.0:
            if st["q_idx"] + 1 >= st["total"]:
                _finish_match(st, now)
            else:
                _start_question(st, now, rng)
            return True
        return False
    # AI 답변 처리
    plan = st.get("bot_plan") or {}
    for key in list(plan.keys()):
        ent = plan[key]
        if ent.get("done"):
            continue
        if now >= ent["at"]:
            ent["done"] = True
            changed = True
            seat = int(key)
            if not st["closed"] and st["answers"][seat] is None and now <= st["deadline"] + 0.25:
                _apply_answer(st, seat, ent["value"], now, rng)
                if st["closed"]:
                    break
    if st["closed"]:
        return True
    if now >= st["deadline"]:
        _close_question(st, now)
        return True
    return changed


def view(st, seat):
    v = base_view(st, seat)
    v["game"] = "ox_quiz"
    q = _q(st)
    v["qNo"] = st["q_idx"] + 1
    v["total"] = st["total"]
    v["q"] = {"text": q["q"], "cat": q["cat"]}
    v["qtime"] = st.get("qtime", 12)
    v["timerTotal"] = st.get("qtime", 12)
    v["closed"] = bool(st["closed"])
    v["interEnd"] = st.get("inter_end", 0.0)
    v["scores"] = list(st["scores"])
    v["streaks"] = list(st["streaks"])
    v["myAnswer"] = st["answers"][seat]["value"] if (seat is not None and 0 <= seat < len(st["answers"]) and st["answers"][seat]) else None
    v["myDone"] = bool(seat is not None and 0 <= seat < len(st["answers"]) and st["answers"][seat] is not None)
    v["reveal"] = None
    if st["closed"] and st.get("last_reveal"):
        rv = st["last_reveal"]
        v["reveal"] = {
            "answer": rv["answer"], "tip": rv["tip"], "cat": rv["cat"],
            "per": rv["per"],
        }
        v["streaks"] = list(st["streaks"])
    v["players"] = [
        {
            "name": p["name"], "bot": p["bot"], "auto": is_auto_any(st, i),
            "score": st["scores"][i],
            "streak": st["streaks"][i],
            "answered": st["answers"][i] is not None,
            "correct": bool(st["answers"][i] and st["answers"][i]["correct"]) if st["closed"] else None,
        }
        for i, p in enumerate(st["players"])
    ]
    v["simultaneous"] = True
    return v


def is_auto_any(st, i):
    from game_common import is_auto
    return is_auto(st, i)
