l,r = map(int, input().split())

if r -l + 1 >= 2019:
    print(0)
else:
    ans = 9999

    for i in range(l, r):
        for j in range(i + 1, r + 1):
            num = (i * j) % 2019
            ans = min(ans, num)
    print(ans)