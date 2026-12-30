package `in`.grkone.mfc.rider.ui.screens

import androidx.compose.animation.AnimatedContent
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.CalendarToday
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import `in`.grkone.mfc.rider.data.PendingCashHandover
import `in`.grkone.mfc.rider.data.formatInr
import `in`.grkone.mfc.rider.ui.components.mfcEntrance
import `in`.grkone.mfc.rider.ui.components.mfcPressScale
import `in`.grkone.mfc.rider.ui.theme.MfcColors

@Composable
fun CashHandoverScreen(
    pendingByBranch: List<PendingCashHandover>,
    initialBranchId: String? = null,
    isBusy: Boolean,
    isOnline: Boolean,
    onBack: () -> Unit,
    onConfirmHandover: (branchId: String?, note: String?) -> Unit,
) {
    var note by rememberSaveable { mutableStateOf("") }
    var selectedBranchId by remember(pendingByBranch, initialBranchId) {
        mutableStateOf(
            initialBranchId?.takeIf { id -> pendingByBranch.any { it.branchId == id } }
                ?: pendingByBranch.firstOrNull()?.branchId
        )
    }
    val pending = pendingByBranch.firstOrNull { it.branchId == selectedBranchId }
        ?: pendingByBranch.firstOrNull()
    val hasPending = pending != null && pending.orderCount > 0 && pending.totalAmountInr > 0.0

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
                text = "Cash Handover",
                fontWeight = FontWeight.Bold,
                fontSize = 19.sp,
                color = MfcColors.Espresso,
                modifier = Modifier.align(Alignment.Center),
            )
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(84.dp)
                    .clip(CircleShape)
                    .background(if (hasPending) MfcColors.SaffronTint else MfcColors.OnlineGreenBg),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = if (hasPending) Icons.Rounded.Payments else Icons.Rounded.CheckCircle,
                    contentDescription = null,
                    tint = if (hasPending) MfcColors.Saffron else MfcColors.OnlineGreen,
                    modifier = Modifier.size(42.dp),
                )
            }

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    text = if (hasPending) "Submit Collected Cash" else "All Caught Up",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = MfcColors.Espresso,
                )
                Text(
                    text = if (hasPending) {
                        "Submit your collected COD cash to ${pending?.branchName ?: "the branch"}. Your branch manager will confirm receipt."
                    } else {
                        "There are no unsubmitted COD collections waiting for handover."
                    },
                    fontSize = 13.sp,
                    color = MfcColors.Muted,
                    textAlign = TextAlign.Center,
                )
            }

            if (pendingByBranch.size > 1) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    pendingByBranch.forEach { group ->
                        val selected = group.branchId == pending?.branchId
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .clickable { selectedBranchId = group.branchId },
                            shape = RoundedCornerShape(12.dp),
                            color = if (selected) MfcColors.Saffron else MfcColors.Card,
                            border = BorderStroke(1.dp, if (selected) MfcColors.Saffron else MfcColors.BorderWarm),
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Text(
                                    text = group.branchName ?: group.branchId.orEmpty(),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (selected) Color.White else MfcColors.Espresso,
                                    maxLines = 1,
                                )
                                Text(
                                    text = formatInr(group.totalAmountInr),
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (selected) Color.White.copy(alpha = 0.9f) else MfcColors.Muted,
                                )
                            }
                        }
                    }
                }
            }

            if (hasPending && pending != null) {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .mfcEntrance(offsetYDp = 12f),
                    color = MfcColors.Card,
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, MfcColors.BorderWarm),
                    shadowElevation = 2.dp,
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        HandoverSummaryRow(
                            icon = Icons.Rounded.CalendarToday,
                            label = "Handover Date",
                            value = pending.handoverDate.ifBlank { "Today" },
                        )
                        HorizontalDivider(color = MfcColors.DividerWarm)
                        HandoverSummaryRow(
                            icon = Icons.Rounded.Payments,
                            label = "Branch COD Total",
                            value = formatInr(pending.totalAmountInr),
                            emphasize = true,
                        )
                        HorizontalDivider(color = MfcColors.DividerWarm)
                        HandoverSummaryRow(
                            icon = Icons.Rounded.ReceiptLong,
                            label = "Orders",
                            value = "${pending.orderCount} ${if (pending.orderCount == 1) "Delivery" else "Deliveries"}",
                        )
                    }
                }

                OutlinedTextField(
                    value = note,
                    onValueChange = { if (it.length <= 300) note = it },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    placeholder = { Text("Optional handover note for branch manager", color = MfcColors.Muted) },
                    maxLines = 3,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = MfcColors.Saffron,
                        unfocusedBorderColor = MfcColors.BorderWarm,
                        focusedContainerColor = MfcColors.Card,
                        unfocusedContainerColor = MfcColors.Card,
                        focusedTextColor = MfcColors.Espresso,
                        unfocusedTextColor = MfcColors.Espresso,
                    ),
                )
            }
            Spacer(Modifier.height(8.dp))
        }

        if (hasPending && pending != null) {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = MfcColors.Card,
                shadowElevation = 8.dp,
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 14.dp),
                ) {
                    Button(
                        onClick = { onConfirmHandover(pending.branchId, note.takeIf { it.isNotBlank() }) },
                        enabled = !isBusy && isOnline,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                            .mfcPressScale(),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MfcColors.Saffron,
                            contentColor = Color.White,
                        ),
                    ) {
                        AnimatedContent(
                            targetState = isBusy,
                            transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(140)) },
                            label = "handover_btn",
                        ) { busy ->
                            if (busy) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = Color.White,
                                    strokeWidth = 2.dp,
                                )
                            } else {
                                Text(
                                    text = "Confirm Handover",
                                    fontSize = 15.5.sp,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HandoverSummaryRow(
    icon: ImageVector,
    label: String,
    value: String,
    emphasize: Boolean = false,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = MfcColors.Saffron,
            modifier = Modifier.size(20.dp),
        )
        Text(
            text = label,
            fontSize = 13.5.sp,
            color = MfcColors.Ink,
            modifier = Modifier.weight(1f),
        )
        Text(
            text = value,
            fontSize = if (emphasize) 22.sp else 14.5.sp,
            fontWeight = FontWeight.Bold,
            color = MfcColors.Espresso,
        )
    }
}
