"""The landmarks, drawn by hand in src/world/marks.ts. The number of the outline in OpenStreetMap, which model, and the way its front faces, in degrees from north."""

MARKS = {
    400546527: ("alcofra-tower", 143),
    498498936: ("cambra-tower", 159),
    543196691: ("alcofra-church", 249),
    406521422: ("cambra-church", 270),
    1310897187: ("carvalhal-church", 265),
    521868814: ("solar", 0),
    521842268: ("stone-chapel", 255),
    264645849: ("chapel", 255),
    1278312557: ("bandstand", 210),
}
# Those without an outline there, measured in the open aerial photo: model, latitude, longitude, width, depth, front.
MORE = [
    ("stone-chapel", 40.630179, -8.191202, 5.4, 14.4, 272),  # São Martinho in Viladra, 12th century
    ("chapel", 40.630774, -8.188978, 3, 3.4, 300),  # Bom Sucesso, on the fair ground
    ("cross", 40.627523, -8.183772, 1.8, 1.8, 215),  # by the parish hall
    ("cemetery", 40.626742, -8.183972, 28.5, 75.5, 341),
    ("cemetery", 40.684763, -8.153418, 53, 43, 0),
    ("cemetery", 40.654957, -8.154508, 20.5, 24.5, 93),
    ("court", 40.637749, -8.199466, 44, 24, 146),  # by the road out of Alcofra
    ("dolmen", 40.607662, -8.213551, 3.9, 3.4, 100),  # Anta da Arca, in the wood by the N230
    ("car", 40.630491, -8.188852, 1.7, 4.2, 50),
    ("car", 40.630215, -8.188568, 1.7, 4.2, 30),
    ("car", 40.630174, -8.188498, 1.7, 4.2, 70),
    ("car", 40.630084, -8.188391, 1.7, 4.2, 60),
    ("car", 40.62738, -8.183688, 1.7, 4.2, 10),
    ("car", 40.627272, -8.183548, 1.7, 4.2, 20),
]
