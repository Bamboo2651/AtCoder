a, b, c, d = map(int, input())
sign = {"+": 1, "-": -1}

for op1 in "+-":
    for op2 in "+-":
        for op3 in "+-":
            total = a + sign[op1] * b + sign[op2] * c + sign[op3] * d

            if total == 7:
                print(f"{a}{op1}{b}{op2}{c}{op3}{d}=7")
                exit()