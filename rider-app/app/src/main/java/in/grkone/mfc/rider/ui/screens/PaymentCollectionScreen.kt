package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.CashHandoverRecord
import `in`.grkone.mfc.rider.data.DailyCodCollection
import `in`.grkone.mfc.rider.data.RiderPaymentSummary
import `in`.grkone.mfc.rider.data.formatInr
import `in`.grkone.mfc.rider.ui.components.formatOrderTime
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors

@Composable
fun PaymentCollectionScreen(
    summary: RiderPaymentSummary,
    onBack: () -> Unit,
    onOpenCashHandover: (branchId: String?) -> Unit,
) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val pendingGroups = summary.effectivePendingByBranch

    Column(modifier = Modifier.fillMaxSize()) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp, vertical = 10.dp),
        ) {
            IconButton(
                onClick = onBack,
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .mfcPressScale(0.88f),
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Back",
                    tint = MfcColors.Espresso,
                )
            }
            Text(
                text = "Payment Collection",
                fontWeight = FontWeight.Bold,
                fontSize = 19.sp,
                color = MfcColors.Espresso,
                modifier = Modifier.align(Alignment.Center),
            )
        }

        // Per-branch pending handover cards (prevents cross-branch total mismatch)
        if (pendingGroups.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                pendingGroups.forEach { group ->
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        color = MfcColors.CreamSoft,
                        border = BorderStroke(1.dp, MfcColors.Saffron.copy(alpha = 0.4f)),
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = if (pendingGroups.size > 1) {
                                        "Ready for ${group.branchName ?: group.branchId.orEmpty()}"
                                    } else {
                                        "Cash ready to hand over"
                                    },
                                    fontSize = 12.sp,
                                    color = MfcColors.SaffronDeep,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(
                                    text = "${formatInr(group.totalAmountInr)} · ${group.orderCount} ${if (group.orderCount == 1) "order" else "orders"}",
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MfcColors.Espresso,
                                )
                            }
                            Button(
                                onClick = { onOpenCashHandover(group.branchId) },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MfcColors.Saffron,
                                    contentColor = Color.White,
                                ),
                                modifier = Modifier.mfcPressScale(0.95f),
                            ) {
                                Text("Submit", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }

        // Segmented Toggle: COD Collections | Handover History
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            shape = RoundedCornerShape(999.dp),
            color = MfcColors.Card,
            border = BorderStroke(1.dp, MfcColors.BorderWarm),
        ) {
            Row(modifier = Modifier.padding(4.dp)) {
                PaymentTabPill("COD Collections", tab == 0, { tab = 0 }, Modifier.weight(1f))
                PaymentTabPill("Handover History", tab == 1, { tab = 1 }, Modifier.weight(1f))
            }
        }

        AnimatedContent(
            targetState = tab,
            transitionSpec = { fadeIn(tween(200)) togetherWith fadeOut(tween(150)) },
            label = "payment_tab_content",
        ) { currentTab ->
            if (currentTab == 0) {
                if (summary.dailyCollections.isEmpty()) {
                    EmptyPaymentState("No COD collections yet", "Collected cash orders will appear here grouped by day.")
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        item { Spacer(Modifier.height(2.dp)) }
                        items(summary.dailyCollections, key = { it.date }) { row ->
                            DailyCollectionCard(row)
                        }
                        item { Spacer(Modifier.height(16.dp)) }
                    }
                }
            } else {
                if (summary.handovers.isEmpty()) {
                    EmptyPaymentState("No cash handovers yet", "Submitted branch cash handovers and their approval status appear here.")
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        item { Spacer(Modifier.height(2.dp)) }
                        items(summary.handovers, key = { it.id }) { row ->
                            HandoverHistoryCard(row)
                        }
                        item { Spacer(Modifier.height(16.dp)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun PaymentTabPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val bg by animateColorAsState(if (selected) MfcColors.Saffron else Color.Transparent, tween(200), label = "ptab_bg")
    val fg by animateColorAsState(if (selected) Color.White else MfcColors.Espresso, tween(200), label = "ptab_fg")
    Box(
        modifier = modifier
            .height(36.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(bg)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(text = label, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, color = fg)
    }
}

@Composable
private fun DailyCollectionCard(row: DailyCodCollection) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = MfcColors.Card,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, MfcColors.BorderWarm),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(MfcColors.SaffronTint),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.AccountBalanceWallet,
                    contentDescription = null,
                    tint = MfcColors.Saffron,
                    modifier = Modifier.size(20.dp),
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(row.date, fontSize = 14.5.sp, fontWeight = FontWeight.Bold, color = MfcColors.Espresso)
                Text(
                    "${row.orderCount} ${if (row.orderCount == 1) "Order" else "Orders"} · ${if (row.allHandedOver) "Handed over" else "Pending handover"}",
                    fontSize = 12.sp,
                    color = MfcColors.Muted,
                )
            }
            Text(
                text = formatInr(row.totalAmountInr),
                fontSize = 15.5.sp,
                fontWeight = FontWeight.Bold,
                color = if (row.allHandedOver) MfcColors.OnlineGreen else MfcColors.Espresso,
            )
        }
    }
}

@Composable
private fun HandoverHistoryCard(row: CashHandoverRecord) {
    val isConfirmed = row.status == "confirmed"
    val isDisputed = row.status == "disputed"
    val statusBg = when {
        isConfirmed -> MfcColors.OnlineGreenBg
        isDisputed -> MfcColors.DangerBg
        else -> MfcColors.SaffronTint
    }
    val statusFg = when {
        isConfirmed -> MfcColors.OnlineGreen
        isDisputed -> MfcColors.Danger
        else -> MfcColors.SaffronDeep
    }
    val statusLabel = when {
        isConfirmed -> "Accepted by branch"
        isDisputed -> "Disputed"
        else -> "Pending acceptance"
    }
    val timeLabel = formatOrderTime(row.createdAt)

    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = MfcColors.Card,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, MfcColors.BorderWarm),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(CircleShape)
                    .background(statusBg),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = when {
                        isConfirmed -> Icons.Rounded.Check
                        isDisputed -> Icons.Rounded.Warning
                        else -> Icons.Rounded.Schedule
                    },
                    contentDescription = null,
                    tint = statusFg,
                    modifier = Modifier.size(18.dp),
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Cash Handover",
                    fontSize = 14.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = MfcColors.Espresso,
                )
                Text(
                    text = "${row.handoverDate}${if (!timeLabel.isNullOrBlank()) ", $timeLabel" else ""} · ${row.branchName}",
                    fontSize = 12.sp,
                    color = MfcColors.Muted,
                )
                Text(
                    text = statusLabel,
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = statusFg,
                )
                if (!row.note.isNullOrBlank()) {
                    Text(
                        text = row.note,
                        fontSize = 11.5.sp,
                        color = MfcColors.Muted,
                    )
                }
            }
            Text(
                text = formatInr(row.totalAmountInr),
                fontSize = 15.5.sp,
                fontWeight = FontWeight.Bold,
                color = statusFg,
            )
        }
    }
}

@Composable
private fun EmptyPaymentState(title: String, subtitle: String) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(32.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title, fontSize = 15.5.sp, fontWeight = FontWeight.Bold, color = MfcColors.Espresso)
            Text(subtitle, fontSize = 12.5.sp, color = MfcColors.Muted)
        }
    }
}
