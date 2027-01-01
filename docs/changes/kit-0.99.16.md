# Kit 0.99.16: a quick correction after a refusal never mixes with the words before it (REQ-135)

**Fault, in every kit since 0.99.3.** After a refused form, `ui/keep-place` put the typed words back up to a tenth of a second after the
refusal was drawn. Somebody who marked the field at once and typed over it got both: "ten" and "500.00" became "ten500.00", and the
next save was refused too. Found by the settings test of Zillions, which stopped its release.

**Fix.** The words are put back in the same moment the refusal is drawn, before anybody can touch the field.

Checked in Zillions: the field marked as soon as the refusal shows and typed over, 12 of 12 wrong before, 12 of 12 right after.

**A brand** with `<KeepPlace />` takes this version in its next release. Nothing else to do.
