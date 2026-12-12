s = input()
t = ""

for c in s:
    if c not in t:
        t += c

print(t)